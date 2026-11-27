// The Wren-2, a two-seat high-wing island hopper, built from simple shapes: fuselage, wing with
// struts, tail, wheels, a spinning propeller and moving control surfaces. Nose points along -Z.
import * as THREE from '../vendor/three.module.min.js';

const CREAM = new THREE.MeshLambertMaterial({ color: '#f4ead2', flatShading: true });
const TEAL = new THREE.MeshLambertMaterial({ color: '#1f8a8a', flatShading: true });
const ORANGE = new THREE.MeshLambertMaterial({ color: '#f08a2c', flatShading: true });
const DARK = new THREE.MeshLambertMaterial({ color: '#2a2e33', flatShading: true });
const GLASS = new THREE.MeshPhongMaterial({ color: '#7ec8e8', shininess: 120, specular: '#ffffff', transparent: true, opacity: 0.7 });

function box(w, h, d, material, x, y, z) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

/** A control surface hinged at its front edge, so rotating it reads as a deflection. */
function hinged(w, h, d, material, x, y, z) {
  const pivot = new THREE.Group();
  pivot.position.set(x, y, z);
  const flap = box(w, h, d, material, 0, 0, d / 2);
  pivot.add(flap);
  return pivot;
}

export function createAircraft() {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Fuselage: a tapered octagonal tube from the cowling to the tail.
  const fuselage = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.32, 7.2, 8), CREAM);
  fuselage.rotation.x = -Math.PI / 2;
  fuselage.position.set(0, 0, 0.9);
  body.add(fuselage);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.77, 0.6, 2.2, 8), TEAL);
  stripe.rotation.x = -Math.PI / 2;
  stripe.position.set(0, 0, -1.2);
  body.add(stripe);
  const cowling = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 1.3, 10), ORANGE);
  cowling.rotation.x = -Math.PI / 2;
  cowling.position.set(0, 0, -3.0);
  body.add(cowling);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.7, 10), ORANGE);
  spinner.rotation.x = -Math.PI / 2;
  spinner.position.set(0, 0, -4.0);
  body.add(spinner);

  // Cabin glazing under the wing.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.78, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), GLASS);
  canopy.scale.set(1, 0.9, 1.9);
  canopy.position.set(0, 0.35, -1.3);
  body.add(canopy);

  // High wing with teal tips, two struts each side.
  const wing = box(11.5, 0.22, 1.7, CREAM, 0, 1.05, -1.0);
  body.add(wing);
  for (const side of [-1, 1]) {
    body.add(box(1.2, 0.24, 1.72, TEAL, side * 5.4, 1.06, -1.0));
    const strut = box(0.1, 1.6, 0.14, DARK, side * 2.0, 0.25, -1.0);
    strut.rotation.z = side * 0.75;
    body.add(strut);
  }
  const aileronLeft = hinged(2.6, 0.1, 0.45, TEAL, -3.6, 1.0, -0.15);
  const aileronRight = hinged(2.6, 0.1, 0.45, TEAL, 3.6, 1.0, -0.15);
  body.add(aileronLeft, aileronRight);

  // Tail: fin, rudder, tailplane, elevator.
  const fin = box(0.12, 1.4, 1.2, CREAM, 0, 0.85, 3.7);
  body.add(fin);
  const rudder = hinged(0.1, 1.3, 0.55, ORANGE, 0, 0.85, 4.3);
  body.add(rudder);
  const tailplane = box(3.6, 0.1, 0.9, CREAM, 0, 0.2, 3.8);
  body.add(tailplane);
  const elevator = hinged(3.6, 0.08, 0.45, TEAL, 0, 0.2, 4.25);
  body.add(elevator);

  // Fixed tricycle-ish gear: two mains and a tail wheel.
  for (const side of [-1, 1]) {
    const leg = box(0.1, 1.0, 0.12, DARK, side * 0.95, -0.9, -1.1);
    leg.rotation.z = side * 0.35;
    body.add(leg);
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 12), DARK);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(side * 1.15, -1.3, -1.1);
    body.add(wheel);
  }
  const tailWheel = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 8), DARK);
  tailWheel.rotation.z = Math.PI / 2;
  tailWheel.position.set(0, -0.45, 4.0);
  body.add(tailWheel);

  // Propeller: two blades and a faint disc when it is spinning fast.
  const prop = new THREE.Group();
  prop.position.set(0, 0, -4.1);
  prop.add(box(0.18, 2.6, 0.06, DARK, 0, 0, 0));
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(1.35, 24),
    new THREE.MeshBasicMaterial({ color: '#cfd6dc', transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }),
  );
  prop.add(disc);
  body.add(prop);

  // Registration on the fuselage sides, painted on a canvas.
  const tag = document.createElement('canvas');
  tag.width = 256;
  tag.height = 64;
  const g = tag.getContext('2d');
  g.fillStyle = '#1f8a8a';
  g.font = 'bold 44px sans-serif';
  g.textAlign = 'center';
  g.fillText('TI-W2', 128, 46);
  const tagTexture = new THREE.CanvasTexture(tag);
  for (const side of [-1, 1]) {
    const label = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.4), new THREE.MeshBasicMaterial({ map: tagTexture, transparent: true }));
    label.position.set(side * 0.62, 0.05, 1.4);
    label.rotation.y = side * Math.PI / 2;
    body.add(label);
  }

  /** Spin the prop with throttle and swing the control surfaces with the pilot's inputs. */
  function animate(dt, throttle, controls, engineOn) {
    const rpm = engineOn ? 12 + throttle * 50 : 0;
    prop.rotation.z += rpm * dt;
    disc.material.opacity = engineOn ? 0.12 + throttle * 0.18 : 0;
    prop.children[0].visible = !engineOn || throttle < 0.25;
    elevator.rotation.x = -controls.pitch * 0.45;
    aileronLeft.rotation.x = controls.roll * 0.4;
    aileronRight.rotation.x = -controls.roll * 0.4;
    rudder.rotation.y = -controls.yaw * 0.5;
  }

  /** Scorch the paint as damage builds; a wreck goes dark. */
  function setDamage(fraction) {
    const c = new THREE.Color('#f4ead2').lerp(new THREE.Color('#6a5f55'), Math.min(1, fraction) * 0.7);
    CREAM.color.copy(c);
  }

  return { object: root, animate, setDamage };
}
