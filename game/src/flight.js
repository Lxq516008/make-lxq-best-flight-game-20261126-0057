// The Wren-2's flight model: throttle and drag set airspeed, lift fades below the stall, banking
// turns the aircraft, fuel burns with throttle, and every touchdown is judged by sink rate, bank
// and where it happened. Pure simulation: no drawing here.
import * as THREE from '../vendor/three.module.min.js';
import { DAMAGE, FUEL, PLANE } from './config.js';
import { heightAt, runwayAt } from './terrain.js';

export const EVENT_TOUCHDOWN = 1;
export const EVENT_CRASH = 2;
export const EVENT_STOPPED = 4;
export const EVENT_LIFTOFF = 8;
export const EVENT_FUEL_OUT = 16;
export const EVENT_STALL = 32;

const GRAVITY = 9.81;
const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const tmpQ = new THREE.Quaternion();
const fwd = new THREE.Vector3();
const right = new THREE.Vector3();
const up = new THREE.Vector3();

/** Heading in degrees (0 north, 90 east) of a forward vector. */
export function headingOf(vector) {
  const h = (Math.atan2(vector.x, -vector.z) * 180) / Math.PI;
  return (h + 360) % 360;
}

/** Orientation for a heading (degrees), pitch and bank (radians). */
export function orientation(headingDeg, pitch = 0, bank = 0, out = new THREE.Quaternion()) {
  const e = new THREE.Euler(pitch, (-headingDeg * Math.PI) / 180, -bank, 'YXZ');
  return out.setFromEuler(e);
}

export function createFlight() {
  const state = {
    position: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    speed: 0,
    sink: 0,
    throttle: 0,
    fuel: FUEL.capacity,
    damage: 0,
    onGround: false,
    crashed: false,
    crashReason: '',
    stalled: false,
    engineOn: true,
    lastTouchdown: null,
    groundRoll: 0,
    time: 0,
  };

  /** Put the aircraft in the air at a point, heading, speed and throttle. */
  function placeAirborne(x, y, z, heading, speed, throttle, fuel) {
    state.position.set(x, y, z);
    orientation(heading, 0, 0, state.quaternion);
    Object.assign(state, { speed, sink: 0, throttle, fuel, damage: 0, onGround: false, crashed: false, crashReason: '', stalled: false, engineOn: true, lastTouchdown: null, time: 0 });
  }

  /** Line the aircraft up on a runway's threshold, engine idling. */
  function placeOnRunway(runway, fuel) {
    const a = (runway.heading * Math.PI) / 180;
    const back = runway.length / 2 - 40;
    state.position.set(runway.x - Math.sin(a) * back, runway.elevation + PLANE.gearHeight, runway.z + Math.cos(a) * back);
    orientation(runway.heading, 0, 0, state.quaternion);
    Object.assign(state, { speed: 0, sink: 0, throttle: 0, fuel, damage: 0, onGround: true, crashed: false, crashReason: '', stalled: false, engineOn: true, lastTouchdown: null, time: 0 });
  }

  function axes() {
    fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
    right.set(1, 0, 0).applyQuaternion(state.quaternion);
    up.set(0, 1, 0).applyQuaternion(state.quaternion);
  }

  /** Bank angle in radians, positive with the right wing down. */
  function bank() {
    axes();
    return Math.asin(Math.max(-1, Math.min(1, -right.y)));
  }

  /** Pitch of the nose above the horizon, radians. */
  function pitch() {
    axes();
    return Math.asin(Math.max(-1, Math.min(1, fwd.y)));
  }

  function surfaceAt(x, z) {
    const ground = heightAt(x, z);
    return { height: Math.max(ground, 0), water: ground < 0.5 && !runwayAt(x, z) };
  }

  function crash(reason) {
    state.crashed = true;
    state.crashReason = reason;
    state.speed = 0;
    state.sink = 0;
    state.throttle = 0;
    state.engineOn = false;
    state.damage = 100;
  }

  /** Judge a touchdown: damage from sink rate, bank and surface, or a crash. */
  function touchdown(sinkRate, surface) {
    const b = Math.abs(bank());
    const p = pitch();
    const strip = runwayAt(state.position.x, state.position.z);
    state.lastTouchdown = { sink: sinkRate, bank: b, speed: state.speed, runway: strip ? strip.name : null, time: state.time };
    if (surface.water) return crash('Ditched in the sea');
    if (sinkRate > DAMAGE.crashSink) return crash('Hit the ground too hard');
    if (b > 0.7) return crash('Wing struck the ground');
    if (p < -0.3) return crash('Nosed into the ground');
    let hurt = Math.max(0, sinkRate - DAMAGE.safeSink) * 9 + Math.max(0, b - DAMAGE.safeBank) * 60;
    if (!strip) hurt = hurt * DAMAGE.grass + 4;
    state.damage = Math.min(100, state.damage + hurt);
    if (state.damage >= 100) crash('Gear collapsed');
  }

  /**
   * Advance one step. `controls` holds pitch, roll, yaw (-1..1), throttle change (-1..1) and brake
   * (bool). Returns a bitmask of the EVENT_ flags that happened in this step.
   */
  function step(dt, controls) {
    if (state.crashed) return 0;
    let events = 0;
    state.time += dt;
    state.throttle = Math.min(1, Math.max(0, state.throttle + controls.throttle * PLANE.throttleRate * dt + (controls.throttleStep ?? 0)));
    if (state.engineOn) {
      state.fuel = Math.max(0, state.fuel - (FUEL.idleBurn + FUEL.fullBurn * state.throttle) * dt);
      if (state.fuel === 0) {
        state.engineOn = false;
        events |= EVENT_FUEL_OUT;
      }
    }
    const thrust = state.engineOn ? state.throttle * PLANE.maxThrust : 0;
    axes();
    const authority = Math.min(1, Math.max(0.12, (state.speed - 6) / 34));

    if (!state.onGround) {
      // Rotate in the aircraft's own frame: pitch about its wing, roll about its nose, yaw about its mast.
      tmpQ.setFromAxisAngle(X, controls.pitch * PLANE.pitchRate * authority * dt);
      state.quaternion.multiply(tmpQ);
      tmpQ.setFromAxisAngle(Z, -controls.roll * PLANE.rollRate * authority * dt);
      state.quaternion.multiply(tmpQ);
      tmpQ.setFromAxisAngle(Y, -controls.yaw * PLANE.yawRate * authority * dt);
      state.quaternion.multiply(tmpQ);
      // Banking turns the aircraft about the vertical, as a real wing's lift does.
      const b = bank();
      const turn = Math.max(-0.75, Math.min(0.75, (GRAVITY * Math.tan(Math.max(-1.3, Math.min(1.3, b)))) / Math.max(22, state.speed)));
      tmpQ.setFromAxisAngle(Y, -turn * dt);
      state.quaternion.premultiply(tmpQ);
      // A little stability: with the stick centred the wings drift back toward level.
      if (Math.abs(controls.roll) < 0.05) {
        tmpQ.setFromAxisAngle(Z, b * 0.35 * dt);
        state.quaternion.multiply(tmpQ);
      }
      state.quaternion.normalize();
      axes();

      const lift = Math.min(1, (state.speed / PLANE.stallSpeed) ** 2);
      const wasStalled = state.stalled;
      state.stalled = state.speed < PLANE.stallSpeed * 0.92;
      if (state.stalled && !wasStalled) events |= EVENT_STALL;
      if (state.stalled) {
        // The nose drops on its own in a stall: the pilot must lower it and add power to recover.
        tmpQ.setFromAxisAngle(X, -0.7 * (1 - lift) * dt * 1.6);
        state.quaternion.multiply(tmpQ);
      }
      const bankLoss = 1 - Math.abs(up.y);
      const targetSink = (1 - lift) * 16 + bankLoss * 5;
      state.sink += (targetSink - state.sink) * Math.min(1, dt * 1.8);
      const accel = thrust - PLANE.drag * state.speed * state.speed - GRAVITY * fwd.y * 0.9;
      state.speed = Math.max(0, state.speed + accel * dt);
      if (state.speed > PLANE.maxSpeed) state.damage = Math.min(100, state.damage + (state.speed - PLANE.maxSpeed) * 0.4 * dt);
      state.position.addScaledVector(fwd, state.speed * dt);
      state.position.y -= state.sink * dt;

      const surface = surfaceAt(state.position.x, state.position.z);
      if (state.position.y - PLANE.gearHeight <= surface.height) {
        const sinkRate = Math.max(0, state.sink - fwd.y * state.speed);
        touchdown(sinkRate, surface);
        events |= EVENT_TOUCHDOWN;
        if (state.crashed) return events | EVENT_CRASH;
        state.onGround = true;
        state.position.y = surface.height + PLANE.gearHeight;
        state.sink = 0;
      }
      if (state.damage >= 100 && !state.crashed) {
        crash('Airframe failed');
        events |= EVENT_CRASH;
      }
      return events;
    }

    // On the ground: steer with roll or yaw, brake, and lift off once fast enough with the nose up.
    const heading = headingOf(fwd);
    const steer = (controls.yaw + controls.roll) * Math.min(1, state.speed / 12) * 0.5;
    const newHeading = heading + (steer * 40 * dt);
    const surface = surfaceAt(state.position.x, state.position.z);
    const strip = runwayAt(state.position.x, state.position.z);
    const friction = strip ? PLANE.groundFriction : PLANE.groundFriction * 6;
    let accel = thrust - PLANE.drag * state.speed * state.speed - friction * GRAVITY * (state.speed > 0.2 ? 1 : 0);
    if (controls.brake) accel -= PLANE.brake;
    state.speed = Math.max(0, state.speed + accel * dt);
    if (!strip && state.speed > 22) state.damage = Math.min(100, state.damage + (state.speed - 22) * 0.35 * dt);
    if (surface.water) {
      crash('Rolled into the sea');
      return events | EVENT_CRASH;
    }
    let nose = 0;
    if (state.speed > PLANE.takeoffSpeed * 0.8 && controls.pitch > 0.1) nose = 0.12 * controls.pitch;
    orientation(newHeading, nose, 0, state.quaternion);
    axes();
    state.position.addScaledVector(fwd, state.speed * dt);
    state.position.y = surfaceAt(state.position.x, state.position.z).height + PLANE.gearHeight;
    state.groundRoll += state.speed * dt;
    if (state.speed >= PLANE.takeoffSpeed && controls.pitch > 0.1) {
      state.onGround = false;
      state.position.y += 0.4;
      state.sink = 0;
      events |= EVENT_LIFTOFF;
    }
    if (state.damage >= 100) {
      crash('Wrecked on rough ground');
      return events | EVENT_CRASH;
    }
    if (state.speed < 0.3 && state.throttle < 0.05) events |= EVENT_STOPPED;
    return events;
  }

  /** The readings the instruments and HUD show. */
  function readings() {
    axes();
    const ground = Math.max(0, heightAt(state.position.x, state.position.z));
    return {
      speedKt: state.speed * 1.944,
      altitudeFt: state.position.y * 3.281,
      aglFt: (state.position.y - PLANE.gearHeight - ground) * 3.281,
      heading: headingOf(fwd),
      pitch: Math.asin(Math.max(-1, Math.min(1, fwd.y))),
      bank: Math.asin(Math.max(-1, Math.min(1, -right.y))),
      climbFpm: (fwd.y * state.speed - state.sink) * 196.85,
      throttle: state.throttle,
      fuel: state.fuel,
      damage: state.damage,
      stalled: state.stalled && !state.onGround,
      onGround: state.onGround,
    };
  }

  return { state, step, readings, placeAirborne, placeOnRunway, bank, pitch };
}
