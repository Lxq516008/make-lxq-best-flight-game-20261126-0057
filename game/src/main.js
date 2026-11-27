// Boot and the one loop. The world is built once; input is read every frame, the flight model and
// the mission advance in fixed 1/60 s steps, then the 3D view and the HUD are drawn. Screens: title,
// play, paused and debrief. ?shot=rings|cockpit|drop|title stages a scene for a screenshot instead.
import * as THREE from '../vendor/three.module.min.js';
import { BEST_KEY, MISSIONS, STEP } from './config.js';
import { createTerrain } from './terrain.js';
import { addLighting, createClouds, createForests, createLighthouse, createRunways, createSea, createSky, createVillages } from './scenery.js';
import { createAircraft } from './aircraft.js';
import { createFlight, EVENT_CRASH, EVENT_STALL, EVENT_TOUCHDOWN } from './flight.js';
import { createMissions, STATUS_FLYING, STATUS_WON } from './missions.js';
import { createCameraRig, VIEW_COCKPIT } from './camera.js';
import { createHud } from './hud.js';
import { drawDebrief, drawPause, drawTitle } from './screens.js';
import { ACTION_BACK, ACTION_CAMERA, ACTION_CONFIRM, ACTION_DROP, ACTION_MUTE, ACTION_PAUSE, ACTION_PICK, createInput } from './input.js';
import { createAudio } from './audio.js';
import { autopilot, stageShot } from './shots.js';

const MAX_FRAME = 0.25;
const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');

const view = document.getElementById('view');
const overlay = document.getElementById('hud');
const status = document.getElementById('status');

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true, preserveDrawingBuffer: Boolean(shot) });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 16 / 9, 1, 30000);
const sky = createSky();
scene.add(sky);
addLighting(scene);
scene.add(createTerrain(), createSea(), createClouds(), createForests(), createVillages(), createRunways(), createLighthouse());

const aircraft = createAircraft();
scene.add(aircraft.object);
const flight = createFlight();
const missions = createMissions(scene);
const rig = createCameraRig(camera);
const hud = createHud(overlay);
const audio = createAudio();
const game = { flight, missions, rig };

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  renderer.setSize(w, h, false);
  overlay.width = w;
  overlay.height = h;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

const projected = new THREE.Vector3();
function project(point) {
  projected.copy(point).project(camera);
  return {
    x: ((projected.x + 1) / 2) * overlay.width,
    y: ((1 - projected.y) / 2) * overlay.height,
    behind: projected.z > 1,
  };
}

function syncAircraft(dt, controls) {
  aircraft.object.position.copy(flight.state.position);
  aircraft.object.quaternion.copy(flight.state.quaternion);
  aircraft.animate(dt, flight.state.throttle, controls, flight.state.engineOn && !flight.state.crashed);
  aircraft.setDamage(flight.state.damage / 100);
  aircraft.object.visible = rig.view !== VIEW_COCKPIT;
  sky.position.copy(camera.position);
}

function render(screen, extra = {}) {
  renderer.render(scene, camera);
  const g = hud.context;
  g.clearRect(0, 0, overlay.width, overlay.height);
  if (screen === 'title') return drawTitle(g, overlay.width, overlay.height, extra.best ?? {}, extra.selected ?? 0);
  hud.draw({ read: flight.readings(), state: flight.state, missions, project, view: rig.view, time: missions.run.time });
  if (screen === 'paused') return drawPause(g, overlay.width, overlay.height);
  if (screen === 'debrief') return drawDebrief(g, overlay.width, overlay.height, missions, missions.stars(), extra.bestScore);
  return [];
}

function readBest() {
  try {
    return JSON.parse(window.localStorage.getItem(BEST_KEY) ?? '{}') || {};
  } catch {
    return {};
  }
}

function saveBest(best) {
  try {
    window.localStorage.setItem(BEST_KEY, JSON.stringify(best));
  } catch {
    // Storage can be off (private windows): bests then last this visit only.
  }
}

function runShot(name) {
  const screen = stageShot(name, game);
  const still = { pitch: 0, roll: 0, yaw: 0 };
  rig.update(STEP, flight.state, true);
  syncAircraft(STEP, still);
  let painted = 0;
  function paint() {
    rig.update(STEP, flight.state, true);
    syncAircraft(0.03, still);
    render(screen, { best: { rings: 3, drop: 2 }, selected: 0 });
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(overlay);
  let screen = 'title';
  let selected = 0;
  let best = readBest();
  let boxes = [];
  let accumulator = 0;
  let last = performance.now();
  let lastBestScore;
  const titleAim = new THREE.Vector3();
  const titleControls = {};

  function announce(message) {
    status.textContent = message;
  }

  function startMission(index) {
    selected = index;
    missions.start(index, flight);
    rig.update(STEP, flight.state, true);
    accumulator = 0;
    screen = 'play';
    announce(`${MISSIONS[index].title}. ${MISSIONS[index].goal}.`);
  }

  function endMission() {
    const m = missions.mission;
    if (missions.run.status === STATUS_WON) {
      audio.win();
      const stars = missions.stars();
      best = { ...best, [m.id]: Math.max(best[m.id] ?? 0, stars), [`${m.id}Score`]: Math.max(best[`${m.id}Score`] ?? 0, missions.run.score) };
      saveBest(best);
      lastBestScore = best[`${m.id}Score`];
    } else {
      audio.lose();
      lastBestScore = undefined;
    }
    screen = 'debrief';
    announce(`${missions.run.status === STATUS_WON ? 'Sortie complete' : 'Sortie failed'}: ${missions.run.result}.`);
  }

  function handle(action) {
    if (action.type === 'start') startMission(action.value);
    else if (action.type === 'menu') { screen = 'title'; titleStart(); }
    else if (action.type === 'resume') screen = 'play';
  }

  function titleStart() {
    missions.start(0, flight);
    flight.placeAirborne(-200, 320, 600, 60, 60, 0.5, 100);
  }
  titleStart();

  function frame(now) {
    const dt = Math.min(MAX_FRAME, (now - last) / 1000);
    last = now;
    const actions = input.drain();
    if (actions.length) audio.unlock();
    for (const action of actions) {
      if (action.type === 'click') {
        const hit = boxes.find((b) => action.x >= b.x && action.x <= b.x + b.w && action.y >= b.y && action.y <= b.y + b.h);
        if (hit) { audio.click(); handle(hit.action); }
        continue;
      }
      if (action.type === ACTION_MUTE) audio.toggleMute();
      if (screen === 'title') {
        if (action.type === ACTION_PICK) selected = action.value;
        if (action.type === ACTION_CONFIRM || action.type === ACTION_DROP) startMission(selected);
      } else if (screen === 'play') {
        if (action.type === ACTION_PAUSE || action.type === ACTION_BACK) screen = 'paused';
        if (action.type === ACTION_CAMERA) rig.toggle();
        if (action.type === ACTION_DROP && missions.drop(flight)) audio.click();
      } else if (screen === 'paused') {
        if (action.type === ACTION_PAUSE || action.type === ACTION_CONFIRM) screen = 'play';
        if (action.type === ACTION_BACK) { screen = 'title'; titleStart(); }
      } else if (screen === 'debrief') {
        if (action.type === ACTION_CONFIRM) startMission(missions.run.status === STATUS_WON ? (missions.index + 1) % MISSIONS.length : missions.index);
        if (action.type === ACTION_BACK) { screen = 'title'; titleStart(); }
      }
    }

    let controls = input.controls();
    if (screen === 'title') {
      // A lazy circuit round Gannet Key behind the menu.
      const t = now / 1000;
      titleAim.set(-900 + Math.cos(t * 0.05) * 900, 300, 600 + Math.sin(t * 0.05) * 900);
      controls = autopilot(flight, titleAim, 120, titleControls);
    }
    if (screen === 'play' || screen === 'debrief' || screen === 'title') {
      accumulator += dt;
      while (accumulator >= STEP) {
        const events = flight.step(STEP, controls);
        controls.throttleStep = 0;
        if (screen === 'play') {
          const ringsBefore = missions.run.ringsDone;
          const deliveredBefore = missions.run.delivered;
          const result = missions.step(STEP, flight, events);
          if (missions.run.ringsDone > ringsBefore) (missions.gates[ringsBefore].clipped ? audio.clip() : audio.ring());
          if (missions.run.delivered > deliveredBefore) audio.delivered();
          if (events & EVENT_STALL) audio.stall();
          if (events & EVENT_TOUCHDOWN && !(events & EVENT_CRASH)) audio.touchdown();
          if (events & EVENT_CRASH) audio.crash();
          if (result !== STATUS_FLYING) { endMission(); break; }
        } else if (screen === 'title' && flight.state.crashed) titleStart();
        accumulator -= STEP;
      }
    }
    rig.update(dt, flight.state);
    syncAircraft(dt, controls);
    audio.update(flight.state.throttle, flight.state.speed, flight.state.engineOn && !flight.state.crashed, screen === 'play');
    boxes = render(screen, { best, selected, bestScore: lastBestScore }) || [];
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
