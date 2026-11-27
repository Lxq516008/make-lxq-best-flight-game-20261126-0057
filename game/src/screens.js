// The screens around a sortie: the title with the three mission cards, the pause card and the
// debrief with stars, stats and what to do next. Each returns the clickable boxes it drew.
import { MISSIONS } from './config.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

function text(g, value, x, y, size, colour, align = 'center', weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillStyle = colour;
  g.fillText(value, x, y);
}

function card(g, x, y, w, h, fill, stroke) {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, 16);
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = 3;
    g.stroke();
  }
}

function star(g, x, y, r, on) {
  g.fillStyle = on ? '#ffc23d' : 'rgba(255,255,255,0.18)';
  g.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const rr = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  g.closePath();
  g.fill();
}

/** Wrap `value` to lines no wider than `width`. */
function wrap(g, value, width) {
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function button(g, x, y, w, h, label, primary, boxes, action) {
  card(g, x, y, w, h, primary ? '#ffb02e' : 'rgba(255,255,255,0.14)', primary ? null : 'rgba(255,255,255,0.4)');
  text(g, label, x + w / 2, y + h / 2 + 1, 18, primary ? '#1b1b1b' : '#ffffff');
  boxes.push({ x, y, w, h, action });
}

/** Title: the game's name, the three sorties as cards with their best stars, and the controls. */
export function drawTitle(g, W, H, best, selected) {
  const boxes = [];
  const shade = g.createLinearGradient(0, 0, 0, H);
  shade.addColorStop(0, 'rgba(6, 20, 40, 0.55)');
  shade.addColorStop(0.45, 'rgba(6, 20, 40, 0.05)');
  shade.addColorStop(1, 'rgba(6, 20, 40, 0.75)');
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.45)';
  g.shadowBlur = 18;
  text(g, 'TERN ISLES', W / 2, H * 0.14, Math.min(92, W / 12), '#fff6e0', 'center', 900);
  g.restore();
  text(g, 'ISLAND AIR COURIER  ·  FLY THE WREN-2', W / 2, H * 0.14 + Math.min(62, W / 18), 18, '#ffc23d', 'center', 700);

  const cw = Math.min(330, (W - 120) / 3);
  const ch = 220;
  const total = cw * 3 + 40;
  const y = H * 0.5 - ch / 2 + 40;
  MISSIONS.forEach((m, i) => {
    const x = W / 2 - total / 2 + i * (cw + 20);
    const on = i === selected;
    card(g, x, y, cw, ch, on ? 'rgba(18, 34, 52, 0.92)' : 'rgba(12, 22, 34, 0.8)', on ? '#ffb02e' : 'rgba(255,255,255,0.25)');
    text(g, `${i + 1}`, x + 26, y + 30, 20, '#ffb02e');
    text(g, m.title, x + 46, y + 30, 22, '#ffffff', 'left');
    g.font = `600 14px ${FONT}`;
    wrap(g, m.brief, cw - 36).forEach((line, k) => text(g, line, x + 18, y + 66 + k * 20, 14, '#c9d6e2', 'left', 600));
    text(g, `Goal: ${m.goal}`, x + 18, y + 148, 14, '#ffe2a8', 'left', 700);
    text(g, `${Math.floor(m.timeLimit / 60)}:${String(m.timeLimit % 60).padStart(2, '0')} daylight · fuel ${m.fuel}%`, x + 18, y + 172, 13, '#9fb4c6', 'left', 600);
    for (let s = 0; s < 3; s += 1) star(g, x + cw - 80 + s * 26, y + 198, 10, s < (best[m.id] ?? 0));
    boxes.push({ x, y, w: cw, h: ch, action: { type: 'start', value: i } });
  });
  button(g, W / 2 - 110, y + ch + 26, 220, 50, 'TAKE OFF  ⏎', true, boxes, { type: 'start', value: selected });
  const help = 'W/S pitch · A/D roll · Q/E rudder · Shift/Ctrl throttle (or wheel) · hold mouse to steer · Space drop · B brake · C view · P pause';
  text(g, help, W / 2, H - 28, 14, '#e8eef4', 'center', 600);
  return boxes;
}

export function drawPause(g, W, H) {
  const boxes = [];
  g.fillStyle = 'rgba(4, 10, 18, 0.55)';
  g.fillRect(0, 0, W, H);
  card(g, W / 2 - 200, H / 2 - 120, 400, 240, 'rgba(12, 22, 34, 0.92)', 'rgba(255,255,255,0.3)');
  text(g, 'PAUSED', W / 2, H / 2 - 72, 34, '#ffffff');
  button(g, W / 2 - 150, H / 2 - 26, 300, 46, 'RESUME', true, boxes, { type: 'resume' });
  button(g, W / 2 - 150, H / 2 + 36, 300, 46, 'MISSIONS', false, boxes, { type: 'menu' });
  return boxes;
}

/** Debrief: won or lost, why, the numbers that decided it, stars, and retry / next / missions. */
export function drawDebrief(g, W, H, missions, stars, best) {
  const boxes = [];
  const run = missions.run;
  const won = run.status === 'won';
  g.fillStyle = 'rgba(4, 10, 18, 0.5)';
  g.fillRect(0, 0, W, H);
  const w = 520;
  const h = 380;
  const x = W / 2 - w / 2;
  const y = H / 2 - h / 2;
  card(g, x, y, w, h, 'rgba(12, 22, 34, 0.94)', won ? '#ffb02e' : '#ff5a43');
  text(g, won ? 'SORTIE COMPLETE' : 'SORTIE FAILED', W / 2, y + 44, 30, won ? '#ffc23d' : '#ff7a63', 'center', 900);
  text(g, missions.mission.title, W / 2, y + 80, 18, '#c9d6e2');
  text(g, run.result, W / 2, y + 114, 20, '#ffffff');
  for (let s = 0; s < 3; s += 1) star(g, W / 2 - 56 + s * 56, y + 162, 22, s < stars);
  const stats = Object.entries(run.stats).filter(([k]) => k !== 'time');
  stats.forEach(([, v], i) => text(g, v, W / 2, y + 206 + i * 24, 16, '#e8eef4', 'center', 600));
  const t = run.time;
  text(g, `Flight time ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`, W / 2, y + 206 + stats.length * 24, 15, '#9fb4c6', 'center', 600);
  text(g, won ? `SCORE ${run.score}` : 'NO SCORE', W / 2, y + 276, 26, '#ffffff', 'center', 900);
  if (won && best !== undefined) text(g, `Best ${best}`, W / 2, y + 300, 13, '#9fb4c6', 'center', 600);
  const by = y + h - 64;
  button(g, x + 24, by, 150, 44, 'RETRY', !won, boxes, { type: 'start', value: missions.index });
  button(g, x + 185, by, 150, 44, 'NEXT', won, boxes, { type: 'start', value: (missions.index + 1) % MISSIONS.length });
  button(g, x + 346, by, 150, 44, 'MISSIONS', false, boxes, { type: 'menu' });
  return boxes;
}
