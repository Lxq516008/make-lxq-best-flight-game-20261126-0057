// The three sorties and their markers in the world: lantern rings to thread, flare-lit villages to
// drop crates on, and a strip to land on. Each mission tracks its own progress, time and score.
import * as THREE from '../vendor/three.module.min.js';
import { MISSIONS, RING, RUNWAYS } from './config.js';
import { EVENT_CRASH, EVENT_STOPPED } from './flight.js';
import { heightAt, runwayLocal } from './terrain.js';

export const STATUS_FLYING = 'flying';
export const STATUS_WON = 'won';
export const STATUS_LOST = 'lost';

const GOLD = new THREE.Color('#ffc23d');
const DIM = new THREE.Color('#b07a2a');
const DONE = new THREE.Color('#6fe08a');

function ringGates(mission) {
  const points = mission.rings.map(([x, y, z]) => new THREE.Vector3(x, Math.max(y, heightAt(x, z) + 120), z));
  return points.map((p, i) => {
    const next = points[i + 1] ?? p.clone().add(p.clone().sub(points[i - 1]));
    const prev = points[i - 1] ?? new THREE.Vector3(mission.start.x, mission.start.y, mission.start.z);
    const normal = next.clone().sub(prev).setY(0).normalize();
    return { position: p, normal, passed: false, clipped: false };
  });
}

/** Approach gates on a 4-degree glide path to a runway's threshold: optional guides, never scored. */
function glideGates(runway) {
  const a = (runway.heading * Math.PI) / 180;
  const dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
  const threshold = new THREE.Vector3(runway.x, runway.elevation, runway.z).addScaledVector(dir, -runway.length / 2 + 60);
  return [1400, 950, 550].map((d) => {
    const p = threshold.clone().addScaledVector(dir, -d);
    p.y = runway.elevation + 8 + d * Math.tan((4 * Math.PI) / 180);
    return { position: p, normal: dir.clone() };
  });
}

export function createMissions(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const torus = new THREE.TorusGeometry(RING.radius, RING.tube, 10, 40);
  const lantern = new THREE.SphereGeometry(3.4, 10, 8);
  const smallTorus = new THREE.TorusGeometry(18, 1.1, 8, 32);
  const beam = new THREE.CylinderGeometry(7, 7, 260, 16, 1, true);
  beam.translate(0, 130, 0);
  const crateGeometry = new THREE.BoxGeometry(3.6, 3.6, 3.6);
  const crateMaterial = new THREE.MeshLambertMaterial({ color: '#c8964f' });
  const parachute = new THREE.SphereGeometry(7, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2);
  const chuteMaterial = new THREE.MeshLambertMaterial({ color: '#ff8a2a', emissive: '#7a2a00', side: THREE.DoubleSide });

  let mission = null;
  let index = 0;
  const run = { status: STATUS_FLYING, time: 0, score: 0, ringsDone: 0, delivered: 0, cratesLeft: 0, messages: [], stats: {}, result: '' };
  let gates = [];
  let targets = [];
  let crates = [];
  let guides = [];

  function clear() {
    for (const child of [...group.children]) group.remove(child);
    gates = [];
    targets = [];
    crates = [];
    guides = [];
  }

  function say(text, seconds = 3) {
    run.messages.push({ text, until: run.time + seconds });
  }

  /** Set up mission `which` and place the aircraft at its start. */
  function start(which, flight) {
    clear();
    index = which;
    mission = MISSIONS[which];
    Object.assign(run, { status: STATUS_FLYING, time: 0, score: 0, ringsDone: 0, delivered: 0, cratesLeft: mission.crates ?? 0, messages: [], stats: {}, result: '' });
    const s = mission.start;
    if (s.runway !== undefined) flight.placeOnRunway(RUNWAYS[s.runway], mission.fuel);
    else flight.placeAirborne(s.x, s.y, s.z, s.heading, s.speed, s.throttle, mission.fuel);

    if (mission.rings) {
      gates = ringGates(mission);
      for (const gate of gates) {
        const mesh = new THREE.Mesh(torus, new THREE.MeshBasicMaterial({ color: DIM.clone() }));
        mesh.position.copy(gate.position);
        mesh.lookAt(gate.position.clone().add(gate.normal));
        const lamp = new THREE.Mesh(lantern, new THREE.MeshBasicMaterial({ color: '#fff1b0' }));
        lamp.position.set(0, RING.radius + 4, 0);
        mesh.add(lamp);
        gate.mesh = mesh;
        group.add(mesh);
      }
    }
    if (mission.targets) {
      for (const [x, y, z] of mission.targets) {
        const flare = new THREE.Mesh(beam, new THREE.MeshBasicMaterial({ color: '#ff4a3a', transparent: true, opacity: 0.28, depthWrite: false }));
        flare.position.set(x, y, z);
        const pad = new THREE.Mesh(new THREE.RingGeometry(mission.hitRadius - 4, mission.hitRadius, 40), new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
        pad.rotation.x = -Math.PI / 2;
        pad.position.set(x, y + 0.6, z);
        group.add(flare, pad);
        targets.push({ position: new THREE.Vector3(x, y, z), flare, pad, done: false });
      }
    }
    if (mission.runway !== undefined) {
      const runway = RUNWAYS[mission.runway];
      for (const gate of glideGates(runway)) {
        const mesh = new THREE.Mesh(smallTorus, new THREE.MeshBasicMaterial({ color: '#69d2ff', transparent: true, opacity: 0.85 }));
        mesh.position.copy(gate.position);
        mesh.lookAt(gate.position.clone().add(gate.normal));
        group.add(mesh);
        guides.push(mesh);
      }
    }
    say(mission.goal, 4);
  }

  /** Where the HUD arrow and minimap point: the next ring, the nearest open flare, or the strip. */
  function target() {
    if (!mission) return null;
    if (gates.length) {
      const g = gates.find((gate) => !gate.passed);
      return g ? g.position : null;
    }
    if (targets.length) {
      const open = targets.filter((t) => !t.done);
      return open.length ? open[0].position : null;
    }
    const runway = RUNWAYS[mission.runway];
    return new THREE.Vector3(runway.x, runway.elevation, runway.z);
  }

  /** Release a crate under the aircraft, carrying its velocity. */
  function drop(flight) {
    if (!mission || !mission.targets || run.cratesLeft <= 0 || flight.state.onGround || run.status !== STATUS_FLYING) return false;
    const fwd = new THREE.Vector3(0, 0, -1).applyQuaternion(flight.state.quaternion);
    const body = new THREE.Mesh(crateGeometry, crateMaterial);
    const chute = new THREE.Mesh(parachute, chuteMaterial);
    chute.position.y = 9;
    chute.visible = false;
    body.add(chute);
    body.position.copy(flight.state.position).y -= 2.5;
    group.add(body);
    crates.push({ mesh: body, chute, velocity: fwd.multiplyScalar(flight.state.speed).setY(fwd.y * flight.state.speed - flight.state.sink), age: 0, landed: false });
    run.cratesLeft -= 1;
    return true;
  }

  function finish(won, text) {
    run.status = won ? STATUS_WON : STATUS_LOST;
    run.result = text;
  }

  function stepRings(flight) {
    const p = flight.state.position;
    const gate = gates.find((g) => !g.passed);
    if (!gate) return;
    const rel = p.clone().sub(gate.position);
    const side = rel.dot(gate.normal);
    if (gate.lastSide !== undefined && gate.lastSide < 0 && side >= 0) {
      const off = rel.addScaledVector(gate.normal, -side).length();
      if (off <= RING.radius + RING.tube + 1.5) {
        gate.passed = true;
        run.ringsDone += 1;
        if (off > RING.radius - RING.tube - 2.5) {
          gate.clipped = true;
          flight.state.damage = Math.min(100, flight.state.damage + 18);
          say('Clipped the frame!', 2);
        } else say(`Ring ${run.ringsDone} of ${gates.length}`, 2);
        gate.mesh.material.color.copy(DONE);
      } else if (off < 160) say('Missed — come round again', 2.5);
    }
    gate.lastSide = side;
    const next = gates.find((g) => !g.passed);
    for (const g of gates) if (!g.passed) g.mesh.material.color.copy(g === next ? GOLD : DIM);
    if (next) next.mesh.scale.setScalar(1 + 0.06 * Math.sin(run.time * 6));
    if (!next) {
      const clean = gates.filter((g) => !g.clipped).length;
      run.stats = { rings: `${gates.length}/${gates.length}`, clean: `${clean} clean`, time: run.time };
      run.score = Math.round(gates.length * 400 + clean * 150 + (mission.timeLimit - run.time) * 12 + flight.state.fuel * 5 - flight.state.damage * 6);
      finish(true, 'Every lantern threaded');
    }
  }

  function stepCrates(dt) {
    if (!targets.length) return;
    for (const crate of crates) {
      if (crate.landed) continue;
      crate.age += dt;
      if (crate.age > 0.8) crate.chute.visible = true;
      const dragK = crate.chute.visible ? 0.9 : 0.05;
      crate.velocity.y -= 9.81 * dt;
      crate.velocity.multiplyScalar(Math.max(0, 1 - dragK * dt));
      crate.mesh.position.addScaledVector(crate.velocity, dt);
      crate.mesh.rotation.y += dt * 0.6;
      const ground = Math.max(0, heightAt(crate.mesh.position.x, crate.mesh.position.z));
      if (crate.mesh.position.y <= ground + 1.2) {
        crate.landed = true;
        crate.chute.visible = false;
        crate.mesh.position.y = ground + 1.2;
        let best = null;
        let bestDist = Infinity;
        for (const t of targets) {
          if (t.done) continue;
          const d = Math.hypot(t.position.x - crate.mesh.position.x, t.position.z - crate.mesh.position.z);
          if (d < bestDist) { bestDist = d; best = t; }
        }
        if (best && bestDist <= mission.hitRadius) {
          best.done = true;
          run.delivered += 1;
          run.score += Math.round(500 + (mission.hitRadius - bestDist) * 12);
          best.flare.material.color.set('#56e07a');
          best.pad.material.color.set('#56e07a');
          say(`Delivered! ${Math.round(bestDist)} m from the flare`, 2.5);
        } else say(best ? `Missed by ${Math.round(bestDist - mission.hitRadius)} m` : 'Crate down', 2.5);
      }
    }
    if (run.delivered === targets.length) {
      run.score += Math.round((mission.timeLimit - run.time) * 6 + run.cratesLeft * 200);
      run.stats = { crates: `${run.delivered}/${targets.length} villages`, spare: `${run.cratesLeft} spare`, time: run.time };
      finish(true, 'All three villages supplied');
    } else if (run.cratesLeft === 0 && crates.every((c) => c.landed)) finish(false, 'Out of crates');
  }

  function stepLanding(flight, events) {
    const runway = RUNWAYS[mission.runway];
    const s = flight.state;
    if (s.onGround && s.speed < 1.5) {
      const { along, across } = runwayLocal(runway, s.position.x, s.position.z);
      const onStrip = Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2 + 4;
      if (onStrip) {
        const td = s.lastTouchdown ?? { sink: 0 };
        run.score = Math.round(2000 - td.sink * 180 - s.damage * 12 + s.fuel * 25 + (mission.timeLimit - run.time) * 4);
        run.stats = { touchdown: `${td.sink.toFixed(1)} m/s sink`, centre: `${Math.abs(across).toFixed(0)} m off centre`, time: run.time };
        finish(true, td.sink < 1.6 ? 'Greaser! Textbook landing' : 'Down and safe at Port Wren');
      } else if (events & EVENT_STOPPED) finish(false, 'Stopped off the strip');
    }
  }

  /** Advance the mission one step after the flight model has moved. */
  function step(dt, flight, events) {
    if (!mission || run.status !== STATUS_FLYING) return run.status;
    run.time += dt;
    run.messages = run.messages.filter((m) => m.until > run.time);
    for (const g of guides) g.rotation.z += dt * 0.5;
    stepCrates(dt);
    if (events & EVENT_CRASH || flight.state.crashed) {
      finish(false, flight.state.crashReason || 'Crashed');
      return run.status;
    }
    if (gates.length) stepRings(flight);
    else if (mission.runway !== undefined) stepLanding(flight, events);
    if (run.status === STATUS_FLYING && run.time >= mission.timeLimit) finish(false, 'The light ran out');
    if (run.status === STATUS_FLYING && !flight.state.engineOn && flight.state.onGround && flight.state.speed < 0.5 && mission.runway === undefined) finish(false, 'Out of fuel');
    return run.status;
  }

  /** One, two or three stars for a finished run. */
  function stars() {
    if (run.status !== STATUS_WON) return 0;
    const bars = { rings: [4800, 5600], drop: [2200, 3000], landing: [2200, 2900] }[mission.id];
    return run.score >= bars[1] ? 3 : run.score >= bars[0] ? 2 : 1;
  }

  return {
    run,
    start,
    step,
    drop,
    target,
    stars,
    get mission() { return mission; },
    get index() { return index; },
    get gates() { return gates; },
    get targets() { return targets; },
    get crates() { return crates; },
  };
}
