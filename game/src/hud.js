// The heads-up display over the 3D view: heading tape, speed and altitude tapes, the instrument
// panel, the mission card, the target marker, the island minimap and the cockpit warnings.
import { RUNWAYS, WORLD } from './config.js';
import { drawAirspeed, drawAltimeter, drawAttitude, drawHeading, drawSmallGauge } from './instruments.js';
import { heightAt } from './terrain.js';
import { VIEW_COCKPIT } from './camera.js';

const GREEN = '#9dffb0';
const AMBER = '#ffc23d';
const RED = '#ff5a43';
const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function text(g, value, x, y, size, colour, align = 'left', weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(value, x, y);
}

function panel(g, x, y, w, h, r = 10, fill = 'rgba(12, 18, 26, 0.62)') {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

/** The island chart for the minimap, rendered once from the height function. */
function buildChart(size) {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const g = canvas.getContext('2d');
  const image = g.createImageData(size, size);
  for (let j = 0; j < size; j += 1) {
    for (let i = 0; i < size; i += 1) {
      const x = (i / size - 0.5) * WORLD.size;
      const z = (j / size - 0.5) * WORLD.size;
      const h = heightAt(x, z);
      let c;
      if (h < 0) c = [34, 92, 128];
      else if (h < 9) c = [226, 208, 150];
      else if (h < 220) c = [104, 160, 72];
      else if (h < 430) c = [92, 120, 80];
      else c = [200, 196, 188];
      const k = (j * size + i) * 4;
      image.data.set([...c, 255], k);
    }
  }
  g.putImageData(image, 0, 0);
  g.strokeStyle = '#2d3036';
  g.lineWidth = 3;
  for (const r of RUNWAYS) {
    const a = (r.heading * Math.PI) / 180;
    const cx = (r.x / WORLD.size + 0.5) * size;
    const cz = (r.z / WORLD.size + 0.5) * size;
    const half = (r.length / WORLD.size) * size * 0.5;
    g.beginPath();
    g.moveTo(cx - Math.sin(a) * half, cz + Math.cos(a) * half);
    g.lineTo(cx + Math.sin(a) * half, cz - Math.cos(a) * half);
    g.stroke();
  }
  return canvas;
}

export function createHud(canvas) {
  const g = canvas.getContext('2d');
  let chart = null;

  /** Heading tape across the top: 5-degree ticks, cardinal letters, the target bug. */
  function headingTape(cx, y, w, heading, bug) {
    panel(g, cx - w / 2, y, w, 44, 8);
    g.save();
    g.beginPath();
    g.rect(cx - w / 2, y, w, 44);
    g.clip();
    const pxPerDeg = w / 90;
    for (let d = Math.floor(heading - 50); d <= heading + 50; d += 1) {
      if (d % 5 !== 0) continue;
      const x = cx + (d - heading) * pxPerDeg;
      const norm = ((d % 360) + 360) % 360;
      g.strokeStyle = GREEN;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y + 44);
      g.lineTo(x, y + (norm % 10 === 0 ? 32 : 37));
      g.stroke();
      if (norm % 30 === 0) {
        const name = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] ?? String(norm).padStart(3, '0');
        text(g, name, x, y + 16, 15, name.length === 1 ? AMBER : GREEN, 'center');
      }
    }
    if (bug !== null) {
      let delta = ((bug - heading + 540) % 360) - 180;
      delta = Math.max(-44, Math.min(44, delta));
      const x = cx + delta * pxPerDeg;
      g.fillStyle = '#ff7ad9';
      g.beginPath();
      g.moveTo(x, y + 30);
      g.lineTo(x - 7, y + 44);
      g.lineTo(x + 7, y + 44);
      g.fill();
    }
    g.restore();
    panel(g, cx - 46, y + 46, 92, 28, 6, 'rgba(6, 10, 14, 0.85)');
    text(g, `HDG ${String(Math.round(heading) % 360).padStart(3, '0')}°`, cx, y + 60, 16, GREEN, 'center');
  }

  /** A vertical tape (speed on the left, altitude on the right) with a boxed readout. */
  function verticalTape(x, cy, h, value, step, labelEvery, title, unit, alignRight) {
    const w = 92;
    panel(g, x, cy - h / 2, w, h, 8);
    g.save();
    g.beginPath();
    g.rect(x, cy - h / 2, w, h);
    g.clip();
    const pxPerUnit = h / (step * 10);
    const base = Math.floor((value - step * 6) / step) * step;
    for (let v = base; v <= value + step * 6; v += step) {
      const y = cy - (v - value) * pxPerUnit;
      const edge = alignRight ? x : x + w;
      const dir = alignRight ? 1 : -1;
      g.strokeStyle = GREEN;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(edge, y);
      g.lineTo(edge + dir * (v % labelEvery === 0 ? 16 : 9), y);
      g.stroke();
      if (v % labelEvery === 0 && v >= 0) text(g, String(v), alignRight ? x + 22 : x + w - 22, y, 13, GREEN, alignRight ? 'left' : 'right', 600);
    }
    g.restore();
    panel(g, x - 4, cy - 17, w + 8, 34, 6, 'rgba(6, 10, 14, 0.92)');
    g.strokeStyle = GREEN;
    g.lineWidth = 1.5;
    g.strokeRect(x - 4, cy - 17, w + 8, 34);
    text(g, String(Math.round(value)), x + w / 2, cy, 20, '#ffffff', 'center');
    text(g, `${title} ${unit}`, x + w / 2, cy - h / 2 - 12, 14, GREEN, 'center');
  }

  /** The lit instrument cluster: a compact strip in chase view, the full panel in the cockpit. */
  function instrumentPanel(W, H, read, cockpit) {
    const r = cockpit ? Math.min(78, W / 15) : Math.min(50, W / 24);
    const gap = r * 2.5;
    const count = 6;
    const width = gap * (count - 1) + r * 2.8;
    const cx = W / 2;
    const cy = H - r * 1.45;
    if (cockpit) {
      const top = H - r * 3.1;
      const grad = g.createLinearGradient(0, top, 0, H);
      grad.addColorStop(0, '#3b3a37');
      grad.addColorStop(1, '#1d1c1a');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(0, H);
      g.lineTo(0, top + 40);
      g.quadraticCurveTo(W / 2, top - 30, W, top + 40);
      g.lineTo(W, H);
      g.fill();
      g.strokeStyle = '#55524c';
      g.lineWidth = 3;
      g.stroke();
      // Canopy frame: the two windscreen posts and the top rail.
      g.strokeStyle = '#2b2a27';
      g.lineWidth = 16;
      g.beginPath();
      g.moveTo(W * 0.08, top + 30);
      g.lineTo(W * 0.2, 0);
      g.moveTo(W * 0.92, top + 30);
      g.lineTo(W * 0.8, 0);
      g.stroke();
    } else {
      panel(g, cx - width / 2, cy - r * 1.3, width, r * 2.6, r * 0.5, 'rgba(20, 22, 26, 0.78)');
    }
    const x0 = cx - (gap * (count - 1)) / 2;
    drawAirspeed(g, x0, cy, r, read);
    drawAttitude(g, x0 + gap, cy, r, read);
    drawAltimeter(g, x0 + gap * 2, cy, r, read);
    drawHeading(g, x0 + gap * 3, cy, r, read);
    drawSmallGauge(g, x0 + gap * 4, cy, r * 0.8, read.fuel / 100, 'FUEL', 0.2);
    drawSmallGauge(g, x0 + gap * 5, cy, r * 0.8, read.throttle, 'PWR');
    // Damage bar under the cluster.
    const bw = width * 0.5;
    const by = cy + r * 1.22;
    {
      g.fillStyle = 'rgba(0,0,0,0.6)';
      g.fillRect(cx - bw / 2, by - 4, bw, 7);
      g.fillStyle = read.damage > 60 ? RED : read.damage > 25 ? AMBER : '#3fcf6a';
      g.fillRect(cx - bw / 2, by - 4, bw * (1 - read.damage / 100), 7);
    }
    return cy - r * 1.4;
  }

  function missionCard(missions) {
    const m = missions.mission;
    const run = missions.run;
    panel(g, 18, 18, 300, 108, 12);
    text(g, m.title.toUpperCase(), 34, 40, 17, AMBER);
    let progress;
    if (m.id === 'rings') progress = `Rings ${run.ringsDone} / ${missions.gates.length}`;
    else if (m.id === 'drop') progress = `Villages ${run.delivered} / ${missions.targets.length}   Crates ${run.cratesLeft}`;
    else progress = 'Land and stop on the strip';
    text(g, m.goal, 34, 64, 14, '#e8eef4', 'left', 600);
    text(g, progress, 34, 88, 16, '#ffffff');
    const left = Math.max(0, m.timeLimit - run.time);
    const clock = `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`;
    text(g, clock, 300, 40, 18, left < 30 ? RED : '#ffffff', 'right');
    text(g, m.id === 'drop' ? 'SPACE drops a crate' : m.id === 'landing' ? 'Follow the blue gates' : 'Gold ring is next', 34, 110, 12, '#9fb4c6', 'left', 600);
  }

  /** A diamond on the target, or an arrow at the screen edge pointing to it, with its distance. */
  function targetMarker(W, H, project, target, from, lift = 0) {
    if (!target) return;
    const p = project(target);
    // A runway is marked from just above, so the strip itself stays in sight.
    if (lift) p.y -= lift;
    const dist = Math.hypot(target.x - from.x, target.z - from.z);
    const label = dist > 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`;
    const margin = 60;
    if (!p.behind && p.x > margin && p.x < W - margin && p.y > margin && p.y < H - margin) {
      g.strokeStyle = '#ff7ad9';
      g.lineWidth = 2.5;
      g.beginPath();
      g.moveTo(p.x, p.y - 14);
      g.lineTo(p.x + 14, p.y);
      g.lineTo(p.x, p.y + 14);
      g.lineTo(p.x - 14, p.y);
      g.closePath();
      g.stroke();
      text(g, label, p.x, p.y + 28, 14, '#ff9be3', 'center');
      return;
    }
    let dx = p.x - W / 2;
    let dy = p.y - H / 2;
    if (p.behind) { dx = -dx; dy = -dy; }
    const a = Math.atan2(dy, dx);
    const rx = W / 2 - margin;
    const ry = H / 2 - margin;
    const t = Math.min(rx / Math.abs(Math.cos(a) || 1e-6), ry / Math.abs(Math.sin(a) || 1e-6));
    const x = W / 2 + Math.cos(a) * t;
    const y = H / 2 + Math.sin(a) * t;
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = '#ff7ad9';
    g.beginPath();
    g.moveTo(16, 0);
    g.lineTo(-8, -11);
    g.lineTo(-8, 11);
    g.fill();
    g.restore();
    text(g, label, x - Math.cos(a) * 30, y - Math.sin(a) * 26, 13, '#ff9be3', 'center');
  }

  function minimap(W, state, heading, missions) {
    const size = 150;
    if (!chart) chart = buildChart(160);
    const x = W - size - 18;
    const y = 18;
    g.save();
    g.beginPath();
    g.roundRect(x, y, size, size, 14);
    g.clip();
    g.drawImage(chart, x, y, size, size);
    const toMap = (wx, wz) => [x + (wx / WORLD.size + 0.5) * size, y + (wz / WORLD.size + 0.5) * size];
    for (const gate of missions.gates) {
      const [mx, my] = toMap(gate.position.x, gate.position.z);
      g.fillStyle = gate.passed ? '#6fe08a' : AMBER;
      g.beginPath();
      g.arc(mx, my, 3, 0, Math.PI * 2);
      g.fill();
    }
    for (const t of missions.targets) {
      const [mx, my] = toMap(t.position.x, t.position.z);
      g.fillStyle = t.done ? '#6fe08a' : RED;
      g.beginPath();
      g.arc(mx, my, 4, 0, Math.PI * 2);
      g.fill();
    }
    const target = missions.target();
    if (target) {
      const [mx, my] = toMap(target.x, target.z);
      g.strokeStyle = '#ff7ad9';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(mx, my, 7, 0, Math.PI * 2);
      g.stroke();
    }
    const [px, py] = toMap(state.position.x, state.position.z);
    g.translate(px, py);
    g.rotate((heading * Math.PI) / 180);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(0, -8);
    g.lineTo(6, 6);
    g.lineTo(0, 3);
    g.lineTo(-6, 6);
    g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.5)';
    g.lineWidth = 2;
    g.beginPath();
    g.roundRect(x, y, size, size, 14);
    g.stroke();
    text(g, 'N', x + size / 2, y + 12, 12, '#ffffff', 'center');
  }

  function warnings(W, cy, read, time) {
    const list = [];
    if (read.stalled) list.push(['STALL', RED]);
    if (!read.onGround && read.aglFt < 180 && read.climbFpm < -900) list.push(['PULL UP', RED]);
    if (read.fuel < 15) list.push([read.fuel <= 0 ? 'ENGINE OUT' : 'LOW FUEL', AMBER]);
    if (read.damage > 60) list.push(['DAMAGE', AMBER]);
    if (!list.length || Math.floor(time * 3) % 2 === 1) return;
    list.forEach(([word, colour], i) => {
      panel(g, W / 2 - 80, cy - 40 - i * 38, 160, 32, 6, 'rgba(40, 0, 0, 0.65)');
      text(g, word, W / 2, cy - 24 - i * 38, 20, colour, 'center');
    });
  }

  /** Paint the whole flying HUD for this frame. */
  function draw({ read, state, missions, project, view, time }) {
    const W = canvas.width;
    const H = canvas.height;
    const cockpit = view === VIEW_COCKPIT;
    const target = missions.target();
    let bug = null;
    if (target) bug = ((Math.atan2(target.x - state.position.x, -(target.z - state.position.z)) * 180) / Math.PI + 360) % 360;
    targetMarker(W, H, project, target, state.position, missions.mission && missions.mission.id === 'landing' ? 46 : 0);
    const panelTop = instrumentPanel(W, H, read, cockpit);
    headingTape(W / 2, 16, Math.min(520, W * 0.42), read.heading, bug);
    const tapeH = Math.min(300, panelTop - 150);
    verticalTape(W * 0.5 - Math.min(420, W * 0.33) - 92, (panelTop + 110) / 2 + 20, tapeH, Math.max(0, read.speedKt), 10, 20, 'SPD', 'KT', false);
    verticalTape(W * 0.5 + Math.min(420, W * 0.33), (panelTop + 110) / 2 + 20, tapeH, Math.max(0, read.altitudeFt), 100, 500, 'ALT', 'FT', true);
    const vsi = Math.round(read.climbFpm / 50) * 50;
    text(g, `${vsi >= 0 ? '+' : ''}${vsi} FPM`, W * 0.5 + Math.min(420, W * 0.33) + 46, (panelTop + 110) / 2 + 20 + tapeH / 2 + 16, 13, GREEN, 'center', 600);
    text(g, `AGL ${Math.max(0, Math.round(read.aglFt))}`, W * 0.5 + Math.min(420, W * 0.33) + 46, (panelTop + 110) / 2 + 20 + tapeH / 2 + 34, 13, GREEN, 'center', 600);
    text(g, `THR ${Math.round(read.throttle * 100)}%`, W * 0.5 - Math.min(420, W * 0.33) - 46, (panelTop + 110) / 2 + 20 + tapeH / 2 + 16, 13, GREEN, 'center', 600);
    missionCard(missions);
    minimap(W, state, read.heading, missions);
    warnings(W, panelTop, read, time);
    const now = missions.run.messages[missions.run.messages.length - 1];
    if (now) {
      g.font = `700 22px ${FONT}`;
      const w = g.measureText(now.text).width + 40;
      panel(g, W / 2 - w / 2, 100, w, 40, 10, 'rgba(10, 16, 24, 0.7)');
      text(g, now.text, W / 2, 120, 22, '#ffffff', 'center');
    }
    text(g, cockpit ? 'C  chase view' : 'C  cockpit view', W - 18, 186, 12, '#dfe8ef', 'right', 600);
  }

  return { draw, context: g };
}
