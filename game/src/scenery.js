// Everything on and above the ground that is not the terrain itself: sky dome and sun, the sea,
// clouds, forests, villages, the two airstrips with their markings and approach lights.
import * as THREE from '../vendor/three.module.min.js';
import { ISLANDS, MISSIONS, RUNWAYS, WORLD } from './config.js';
import { createRandom, fbm } from './random.js';
import { heightAt, runwayAt, runwayLocal } from './terrain.js';

export const SKY_TOP = new THREE.Color('#3f86d6');
export const SKY_HORIZON = new THREE.Color('#cfe6f2');

/** A gradient dome that follows the camera, warm near the sun. */
export function createSky() {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      top: { value: SKY_TOP },
      horizon: { value: SKY_HORIZON },
      sunDir: { value: new THREE.Vector3(0.45, 0.5, -0.74).normalize() },
    },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: [
      'uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDir; varying vec3 vDir;',
      'void main(){',
      ' float h = clamp(vDir.y, 0.0, 1.0);',
      ' vec3 col = mix(horizon, top, pow(h, 0.55));',
      ' float s = max(dot(normalize(vDir), sunDir), 0.0);',
      ' col += vec3(1.0, 0.86, 0.6) * (pow(s, 6.0) * 0.25 + pow(s, 400.0) * 1.6);',
      ' if (vDir.y < 0.0) col = horizon;',
      ' gl_FragColor = vec4(col, 1.0);',
      '}',
    ].join('\n'),
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(30000, 32, 16), material);
  mesh.renderOrder = -1;
  return mesh;
}

/** Sun, sky fill and the fog that softens the horizon into the sky colour. */
export function addLighting(scene) {
  scene.fog = new THREE.Fog(SKY_HORIZON, 1800, 9000);
  scene.add(new THREE.HemisphereLight('#dff1ff', '#6d8a4a', 1.4));
  const sun = new THREE.DirectionalLight('#fff3dc', 2.2);
  sun.position.set(450, 500, -740);
  scene.add(sun);
}

/** The sea: one large plane, and a lighter shallows ring is the seabed showing through. */
export function createSea() {
  const material = new THREE.MeshPhongMaterial({
    color: '#2f8fbf', specular: '#ffffff', shininess: 60, transparent: true, opacity: 0.86, flatShading: true,
  });
  const geometry = new THREE.PlaneGeometry(60000, 60000, 1, 1);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.y = WORLD.seaLevel;
  return mesh;
}

/** Clouds: clusters of flattened puffs drifting high over the islands. */
export function createClouds() {
  const random = createRandom(41);
  const puff = new THREE.IcosahedronGeometry(1, 1);
  const material = new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#c9d9e6', emissiveIntensity: 0.35, flatShading: true });
  const count = 46 * 6;
  const mesh = new THREE.InstancedMesh(puff, material, count);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let index = 0;
  for (let c = 0; c < 46; c += 1) {
    const cx = (random() - 0.5) * 9000;
    const cz = (random() - 0.5) * 9000;
    const cy = 700 + random() * 400;
    for (let k = 0; k < 6; k += 1) {
      p.set(cx + (random() - 0.5) * 260, cy + (random() - 0.5) * 40, cz + (random() - 0.5) * 160);
      const r = 60 + random() * 90;
      s.set(r, r * 0.45, r * 0.8);
      m.compose(p, q, s);
      mesh.setMatrixAt(index, m);
      index += 1;
    }
  }
  return mesh;
}

/** Forests: instanced cone pines on gentle green ground, away from strips and villages. */
export function createForests() {
  const random = createRandom(13);
  const crown = new THREE.ConeGeometry(1, 2.4, 6);
  crown.translate(0, 1.9, 0);
  const trunk = new THREE.CylinderGeometry(0.18, 0.22, 0.9, 5);
  trunk.translate(0, 0.45, 0);
  const max = 2600;
  const crowns = new THREE.InstancedMesh(crown, new THREE.MeshLambertMaterial({ color: '#2f6b35', flatShading: true }), max);
  const trunks = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: '#6b4a2f' }), max);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let n = 0;
  for (let tries = 0; tries < 40000 && n < max; tries += 1) {
    const x = (random() - 0.5) * WORLD.size;
    const z = (random() - 0.5) * WORLD.size;
    const h = heightAt(x, z);
    if (h < 14 || h > 360) continue;
    if (fbm(x / 300, z / 300, 5, 3) < 0.5) continue;
    if (Math.abs(heightAt(x + 12, z) - h) > 9) continue;
    if (nearPad(x, z)) continue;
    const size = 3.2 + random() * 3.2;
    p.set(x, h - 0.5, z);
    s.set(size, size * (0.9 + random() * 0.5), size);
    m.compose(p, q, s);
    crowns.setMatrixAt(n, m);
    trunks.setMatrixAt(n, m);
    n += 1;
  }
  crowns.count = n;
  trunks.count = n;
  const group = new THREE.Group();
  group.add(crowns, trunks);
  return group;
}

function nearPad(x, z) {
  if (runwayAt(x, z)) return true;
  for (const runway of RUNWAYS) {
    if (Math.hypot(x - runway.x, z - runway.z) < runway.length * 0.75) return true;
    // Keep both approach corridors clear, so the strip is seen from the final approach.
    const { along, across } = runwayLocal(runway, x, z);
    if (Math.abs(across) < 140 && Math.abs(along) < runway.length / 2 + 1600) return true;
  }
  for (const mission of MISSIONS) for (const t of mission.targets ?? []) if (Math.hypot(x - t[0], z - t[2]) < 90) return true;
  return false;
}

/** Villages: white houses with red roofs ringed round each drop flare, and a harbour at Port Wren. */
export function createVillages() {
  const random = createRandom(29);
  const spots = [];
  for (const mission of MISSIONS) for (const t of mission.targets ?? []) spots.push({ x: t[0], z: t[2], n: 9, r: 55 });
  spots.push({ x: 1950, z: 1750, n: 14, r: 110 });
  spots.push({ x: -1150, z: 1450, n: 6, r: 50 });
  const body = new THREE.BoxGeometry(1, 1, 1);
  body.translate(0, 0.5, 0);
  const roof = new THREE.ConeGeometry(0.8, 0.7, 4);
  roof.rotateY(Math.PI / 4);
  roof.translate(0, 1.35, 0);
  const total = spots.reduce((sum, spot) => sum + spot.n, 0);
  const walls = new THREE.InstancedMesh(body, new THREE.MeshLambertMaterial({ color: '#f3ece0' }), total);
  const roofs = new THREE.InstancedMesh(roof, new THREE.MeshLambertMaterial({ color: '#c8553d', flatShading: true }), total);
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  const p = new THREE.Vector3();
  let n = 0;
  for (const spot of spots) {
    for (let k = 0; k < spot.n; k += 1) {
      const angle = (k / spot.n) * Math.PI * 2 + random() * 0.4;
      const dist = spot.r * (0.55 + random() * 0.5);
      const x = spot.x + Math.cos(angle) * dist;
      const z = spot.z + Math.sin(angle) * dist;
      const w = 9 + random() * 6;
      p.set(x, heightAt(x, z) - 0.3, z);
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      s.set(w, 6 + random() * 3, w * 0.8);
      m.compose(p, q, s);
      walls.setMatrixAt(n, m);
      roofs.setMatrixAt(n, m);
      n += 1;
    }
  }
  const group = new THREE.Group();
  group.add(walls, roofs);
  return group;
}

/** Asphalt with threshold bars, a dashed centre line and the runway's number painted on. */
function runwayTexture(runway) {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 1024;
  const g = canvas.getContext('2d');
  g.fillStyle = '#3d4045';
  g.fillRect(0, 0, 128, 1024);
  g.fillStyle = '#f2f2ee';
  g.fillRect(4, 0, 3, 1024);
  g.fillRect(121, 0, 3, 1024);
  for (let y = 120; y < 904; y += 56) g.fillRect(62, y, 4, 30);
  for (const y0 of [8, 976]) for (let x = 14; x < 118; x += 14) g.fillRect(x, y0, 8, 40);
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  const number = String(Math.round(runway.heading / 10) % 36 || 36).padStart(2, '0');
  const back = String(Math.round(((runway.heading + 180) % 360) / 10) % 36 || 36).padStart(2, '0');
  g.save();
  g.translate(64, 1024 - 70);
  g.fillText(number, 0, 0);
  g.restore();
  g.save();
  g.translate(64, 70);
  g.rotate(Math.PI);
  g.fillText(back, 0, 0);
  g.restore();
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 8;
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

/** The airstrips: painted surface, edge lights, approach strobes and a windsock each. */
export function createRunways() {
  const group = new THREE.Group();
  const lightGeometry = new THREE.SphereGeometry(1.1, 6, 4);
  const white = new THREE.MeshBasicMaterial({ color: '#fff7c8' });
  const amber = new THREE.MeshBasicMaterial({ color: '#ffb340' });
  for (const runway of RUNWAYS) {
    const a = (runway.heading * Math.PI) / 180;
    const strip = new THREE.Mesh(
      new THREE.PlaneGeometry(runway.width, runway.length),
      new THREE.MeshLambertMaterial({ map: runwayTexture(runway), polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 }),
    );
    strip.rotation.x = -Math.PI / 2;
    strip.rotation.z = -a;
    strip.position.set(runway.x, runway.elevation + 0.6, runway.z);
    group.add(strip);
    const dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    const side = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    for (let s = -runway.length / 2; s <= runway.length / 2; s += 60) {
      for (const k of [-1, 1]) {
        const light = new THREE.Mesh(lightGeometry, white);
        light.position.copy(dir).multiplyScalar(s).addScaledVector(side, k * (runway.width / 2 + 3));
        light.position.x += runway.x;
        light.position.z += runway.z;
        light.position.y = runway.elevation + 1;
        group.add(light);
      }
    }
    for (const end of [-1, 1]) {
      for (let k = 1; k <= 6; k += 1) {
        const light = new THREE.Mesh(lightGeometry, amber);
        const along = end * (runway.length / 2 + k * 40);
        light.position.copy(dir).multiplyScalar(along);
        light.position.x += runway.x;
        light.position.z += runway.z;
        light.position.y = Math.max(runway.elevation, heightAt(light.position.x, light.position.z), 0) + 2;
        light.scale.setScalar(1.6);
        group.add(light);
      }
    }
    group.add(createWindsock(runway, side));
  }
  return group;
}

function createWindsock(runway, side) {
  const group = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 14, 6), new THREE.MeshLambertMaterial({ color: '#dddddd' }));
  pole.position.y = 7;
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.6, 9, 8, 1, true), new THREE.MeshLambertMaterial({ color: '#ff6a2a', side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2;
  sock.position.set(4.5, 13, 0);
  group.add(pole, sock);
  group.position.set(runway.x + side.x * (runway.width / 2 + 40), runway.elevation, runway.z + side.z * (runway.width / 2 + 40));
  return group;
}

/** A striped lighthouse on Port Wren's point: a landmark to find the strip by. */
export function createLighthouse() {
  const island = ISLANDS[2];
  const x = island.x + 520;
  const z = island.z + 260;
  const group = new THREE.Group();
  for (let k = 0; k < 5; k += 1) {
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(5 - k * 0.5, 5.4 - k * 0.5, 8, 10),
      new THREE.MeshLambertMaterial({ color: k % 2 ? '#d8402f' : '#fafafa' }),
    );
    band.position.y = 4 + k * 8;
    group.add(band);
  }
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(3.2, 10, 8), new THREE.MeshBasicMaterial({ color: '#fff2a8' }));
  lamp.position.y = 44;
  group.add(lamp);
  group.position.set(x, Math.max(2, heightAt(x, z)) - 1, z);
  return group;
}
