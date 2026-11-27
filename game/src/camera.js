// Two views: a chase camera that trails the Wren-2 with a soft spring and only leans part-way into
// a bank (so it never fights the pilot), and a cockpit seat behind the panel looking past the cowling.
import * as THREE from '../vendor/three.module.min.js';
import { heightAt } from './terrain.js';

export const VIEW_CHASE = 'chase';
export const VIEW_COCKPIT = 'cockpit';

const fwd = new THREE.Vector3();
const up = new THREE.Vector3();
const desired = new THREE.Vector3();
const look = new THREE.Vector3();
const blendUp = new THREE.Vector3();

export function createCameraRig(camera) {
  let view = VIEW_CHASE;
  const smoothPos = new THREE.Vector3();
  const smoothLook = new THREE.Vector3();
  let primed = false;

  /** Follow the aircraft. `snap` jumps straight to the resting position (new mission, screenshots). */
  function update(dt, state, snap = false) {
    fwd.set(0, 0, -1).applyQuaternion(state.quaternion);
    up.set(0, 1, 0).applyQuaternion(state.quaternion);
    if (view === VIEW_COCKPIT) {
      camera.position.set(0, 0.62, -0.9).applyQuaternion(state.quaternion).add(state.position);
      camera.quaternion.copy(state.quaternion);
      camera.rotateX(-0.06);
      camera.fov = 72;
      camera.updateProjectionMatrix();
      primed = false;
      return;
    }
    const flat = new THREE.Vector3(fwd.x, 0, fwd.z);
    if (flat.lengthSq() < 1e-4) flat.set(0, 0, -1);
    flat.normalize();
    desired.copy(state.position).addScaledVector(flat, -24).addScaledVector(fwd, -4);
    desired.y += 6.5 - fwd.y * 6;
    const floor = Math.max(0, heightAt(desired.x, desired.z)) + 3;
    if (desired.y < floor) desired.y = floor;
    look.copy(state.position).addScaledVector(fwd, 40);
    look.y += 2;
    if (snap || !primed) {
      smoothPos.copy(desired);
      smoothLook.copy(look);
      primed = true;
    } else {
      const k = 1 - Math.exp(-dt * 5.5);
      smoothPos.lerp(desired, k);
      smoothLook.lerp(look, 1 - Math.exp(-dt * 9));
    }
    camera.position.copy(smoothPos);
    blendUp.set(0, 1, 0).lerp(up, 0.3).normalize();
    camera.up.copy(blendUp);
    camera.lookAt(smoothLook);
    camera.fov = 62;
    camera.updateProjectionMatrix();
  }

  return {
    update,
    get view() { return view; },
    set view(v) { view = v; primed = false; },
    toggle() { view = view === VIEW_CHASE ? VIEW_COCKPIT : VIEW_CHASE; primed = false; },
  };
}
