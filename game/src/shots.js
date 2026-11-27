// The screenshot scenes behind ?shot=rings|cockpit|drop|title. Each starts a real mission and flies
// it forward with the game's own flight model, steered by a simple autopilot, so the frame is what
// a sortie really looks like. The same scene always gives the same frame.
import * as THREE from '../vendor/three.module.min.js';
import { RUNWAYS, STEP } from './config.js';
import { VIEW_CHASE, VIEW_COCKPIT } from './camera.js';

const DEG = Math.PI / 180;

/** Steer toward `target` at about `speedKt`: bank into the turn, pitch for the height, work the throttle. */
export function autopilot(flight, target, speedKt, out = {}) {
  const s = flight.state;
  const read = flight.readings();
  const dx = target.x - s.position.x;
  const dz = target.z - s.position.z;
  const dist = Math.hypot(dx, dz);
  const want = (Math.atan2(dx, -dz) / DEG + 360) % 360;
  const err = ((want - read.heading + 540) % 360) - 180;
  const bank = Math.max(-0.95, Math.min(0.95, err * 0.03));
  const climb = Math.max(-0.14, Math.min(0.18, ((target.y - s.position.y) / Math.max(120, dist)) * 1.3));
  out.roll = Math.max(-1, Math.min(1, (bank - read.bank) * 3));
  out.pitch = Math.max(-1, Math.min(1, (climb - read.pitch) * 5 + Math.abs(read.bank) * 0.25));
  out.yaw = 0;
  out.throttle = Math.max(-1, Math.min(1, (speedKt - read.speedKt) * 0.08));
  out.throttleStep = 0;
  out.brake = false;
  return out;
}

/** Hold the runway's centre line and a 4-degree glide path to `threshold` (metres along the strip). */
export function glideSlope(flight, runway, threshold, out) {
  const p = flight.state.position;
  const read = flight.readings();
  const a = runway.heading * DEG;
  const along = (p.x - runway.x) * Math.sin(a) - (p.z - runway.z) * Math.cos(a);
  const across = (p.x - runway.x) * Math.cos(a) + (p.z - runway.z) * Math.sin(a);
  const path = runway.elevation + Math.max(0, threshold - along) * Math.tan(4 * DEG) + 3;
  const wantPitch = -0.07 + (path - p.y) * 0.01;
  out.throttle = (78 - read.speedKt) * 0.1;
  out.pitch = Math.max(-1, Math.min(1, (wantPitch - read.pitch) * 6));
  out.roll = Math.max(-1, Math.min(1, (-across * 0.004 - read.bank) * 3));
  return out;
}

function fly(game, seconds, target, speedKt, beforeStep) {
  const controls = {};
  for (let t = 0; t < seconds; t += STEP) {
    const aim = typeof target === 'function' ? target() : target;
    if (!aim) break;
    autopilot(game.flight, aim, speedKt, controls);
    if (beforeStep && beforeStep(t, controls) === false) break;
    const events = game.flight.step(STEP, controls);
    game.missions.step(STEP, game.flight, events);
  }
}

/**
 * Stage the named scene in `game` (flight, missions, camera rig) and return the screen to draw over
 * it: 'play' for the flying scenes, 'title' for the title.
 */
export function stageShot(name, game) {
  const { flight, missions, rig } = game;
  if (name === 'cockpit') {
    // Last Light Landing: short final to Port Wren Strip on the 4-degree glide path, seen from the seat.
    missions.start(2, flight);
    const runway = RUNWAYS[1];
    const a = runway.heading * DEG;
    const threshold = -runway.length / 2 + 60;
    const out = 1500;
    flight.placeAirborne(
      runway.x + Math.sin(a) * (threshold - out), runway.elevation + out * Math.tan(4 * DEG) + 3,
      runway.z - Math.cos(a) * (threshold - out), runway.heading, 42, 0.3, 16,
    );
    const controls = { yaw: 0, throttleStep: 0, brake: false };
    for (let t = 0; t < 25; t += STEP) {
      glideSlope(flight, runway, threshold, controls);
      const events = flight.step(STEP, controls);
      missions.step(STEP, flight, events);
    }
    rig.view = VIEW_COCKPIT;
    return 'play';
  }
  if (name === 'drop') {
    // Medicine Drop: running in on the first village's flare, crate armed, a few seconds out.
    missions.start(1, flight);
    const target = missions.targets[0].position;
    const back = new THREE.Vector3(target.x + 1500, target.y + 160, target.z - 700);
    const heading = (Math.atan2(target.x - back.x, -(target.z - back.z)) / DEG + 360) % 360;
    flight.placeAirborne(back.x, back.y, back.z, heading, 52, 0.35, 66);
    // Offset the line a little so the village sits beside the aircraft, not hidden behind it.
    const aim = new THREE.Vector3(target.x - 120, target.y + 140, target.z - 300);
    fly(game, 40, aim, 100, () => Math.hypot(flight.state.position.x - target.x, flight.state.position.z - target.z) > 640);
    rig.view = VIEW_CHASE;
    return 'play';
  }
  if (name === 'title') {
    missions.start(0, flight);
    fly(game, 3, new THREE.Vector3(600, 240, -300), 120);
    rig.view = VIEW_CHASE;
    return 'title';
  }
  // Lantern Run (the cover): two rings threaded, the gold third ring ahead.
  missions.start(0, flight);
  fly(game, 120, () => (missions.run.ringsDone >= 2 ? null : missions.target()), 125);
  const next = missions.target();
  fly(game, 30, next, 120, () => flight.state.position.distanceTo(next) > 260);
  rig.view = VIEW_CHASE;
  return 'play';
}
