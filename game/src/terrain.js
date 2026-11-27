// The archipelago's ground: one height function (used by the flight model, the missions and the
// mesh alike), runway and village pads flattened into it, and the coloured low-poly terrain mesh.
import * as THREE from '../vendor/three.module.min.js';
import { ISLANDS, MISSIONS, RUNWAYS, WORLD } from './config.js';
import { fbm } from './random.js';

function smoothstep(edge0, edge1, x) {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Height of the islands before any pad is flattened in. */
function rawHeight(x, z) {
  let best = -40;
  for (const island of ISLANDS) {
    const d = Math.hypot(x - island.x, z - island.z) / island.r;
    // A wobbly coastline: the radius breathes with low-frequency noise.
    const wobble = 0.82 + 0.36 * fbm(x / 900 + 31, z / 900 - 7, WORLD.seed, 3);
    const mask = smoothstep(1, 0, d / wobble);
    if (mask <= 0) continue;
    const ridges = fbm(x / 520, z / 520, WORLD.seed + 3, 5);
    const h = Math.pow(mask, 1.4) * (0.3 + 0.95 * ridges) * WORLD.maxHeight * island.h - 14;
    if (h > best) best = h;
  }
  return best;
}

/** Runway-local coordinates: `along` the heading and `across` it, metres from the centre. */
export function runwayLocal(runway, x, z) {
  const a = (runway.heading * Math.PI) / 180;
  const dx = x - runway.x;
  const dz = z - runway.z;
  const along = dx * Math.sin(a) - dz * Math.cos(a);
  const across = dx * Math.cos(a) + dz * Math.sin(a);
  return { along, across };
}

const pads = [];
for (const runway of RUNWAYS) {
  const h = Math.min(40, Math.max(14, rawHeight(runway.x, runway.z)));
  runway.elevation = h;
  pads.push({ kind: 'runway', runway, h });
}
for (const mission of MISSIONS) {
  for (const target of mission.targets ?? []) {
    const h = Math.max(8, rawHeight(target[0], target[2]));
    target[1] = h;
    pads.push({ kind: 'village', x: target[0], z: target[2], r: 70, h });
  }
}

/** Ground height in metres at world (x, z); below 0 is sea floor. */
export function heightAt(x, z) {
  let h = rawHeight(x, z);
  for (const pad of pads) {
    let w;
    if (pad.kind === 'runway') {
      const { along, across } = runwayLocal(pad.runway, x, z);
      const ea = Math.abs(along) - (pad.runway.length / 2 + 70);
      const ec = Math.abs(across) - (pad.runway.width / 2 + 45);
      // A wide gentle valley round each strip, so approaches are open and the pad is no trench.
      w = 1 - smoothstep(0, 700, Math.max(ea, ec, 0));
    } else {
      const d = Math.hypot(x - pad.x, z - pad.z);
      w = 1 - smoothstep(pad.r, pad.r + 110, d);
    }
    if (w > 0) h = h + (pad.h - h) * w;
  }
  return h;
}

/** Is (x, z) on a runway's paved surface? Returns that runway or null. */
export function runwayAt(x, z) {
  for (const runway of RUNWAYS) {
    const { along, across } = runwayLocal(runway, x, z);
    if (Math.abs(along) <= runway.length / 2 && Math.abs(across) <= runway.width / 2 + 4) return runway;
  }
  return null;
}

const SAND = new THREE.Color('#e8d49a');
const GRASS = new THREE.Color('#7fb24a');
const MEADOW = new THREE.Color('#a4c45a');
const FOREST = new THREE.Color('#4f8a3c');
const ROCK = new THREE.Color('#8f8274');
const SNOW = new THREE.Color('#f4f1ea');
const SEABED = new THREE.Color('#5fb7b0');

/** Terrain colour for a height and a slope (0 flat, 1 cliff), with a little noise for variety. */
function groundColour(h, slope, n, out) {
  if (h < 0) return out.copy(SEABED).lerp(SAND, Math.max(0, 1 + h / 25));
  if (h < 9) return out.copy(SAND);
  if (h < 220) out.copy(GRASS).lerp(n > 0.5 ? FOREST : MEADOW, Math.abs(n - 0.5) * 1.6);
  else if (h < 430) out.copy(FOREST).lerp(ROCK, smoothstep(220, 430, h));
  else out.copy(ROCK).lerp(SNOW, smoothstep(470, 560, h));
  if (slope > 0.55) out.lerp(ROCK, smoothstep(0.55, 0.9, slope));
  return out;
}

/** Build the terrain mesh: a flat-shaded grid lifted to heightAt, coloured per face. */
export function createTerrain() {
  const { size, segments } = WORLD;
  const geometry = new THREE.PlaneGeometry(size, size, segments, segments);
  geometry.rotateX(-Math.PI / 2);
  const pos = geometry.attributes.position;
  for (let i = 0; i < pos.count; i += 1) pos.setY(i, heightAt(pos.getX(i), pos.getZ(i)));
  const flat = geometry.toNonIndexed();
  const p = flat.attributes.position;
  const colours = new Float32Array(p.count * 3);
  const c = new THREE.Color();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i);
    b.fromBufferAttribute(p, i + 1);
    d.fromBufferAttribute(p, i + 2);
    const cx = (a.x + b.x + d.x) / 3;
    const cz = (a.z + b.z + d.z) / 3;
    const h = (a.y + b.y + d.y) / 3;
    const slope = (Math.max(a.y, b.y, d.y) - Math.min(a.y, b.y, d.y)) / (size / segments);
    groundColour(h, Math.min(1, slope), fbm(cx / 160, cz / 160, 99, 2), c);
    for (let k = 0; k < 3; k += 1) colours.set([c.r, c.g, c.b], (i + k) * 3);
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  flat.computeVertexNormals();
  const mesh = new THREE.Mesh(flat, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = false;
  return mesh;
}
