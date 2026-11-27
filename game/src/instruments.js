// The round panel instruments, drawn lit on a 2D canvas: airspeed, attitude, altimeter, heading,
// and the small fuel and throttle gauges. Each takes the readings from flight.readings().

const FACE = '#14181d';
const BEZEL = '#3a3f46';
const LIT = '#ffe7b0';
const NEEDLE = '#ffffff';
const WARN = '#ff5a43';

function bezel(g, x, y, r) {
  const ring = g.createRadialGradient(x, y, r * 0.86, x, y, r * 1.12);
  ring.addColorStop(0, '#22262c');
  ring.addColorStop(0.5, BEZEL);
  ring.addColorStop(1, '#16191d');
  g.fillStyle = ring;
  g.beginPath();
  g.arc(x, y, r * 1.12, 0, Math.PI * 2);
  g.fill();
  const face = g.createRadialGradient(x, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, '#232a31');
  face.addColorStop(1, FACE);
  g.fillStyle = face;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

/** Warm backlight glow over a dial, so the instruments read as lit. */
function glow(g, x, y, r) {
  const light = g.createRadialGradient(x, y, 0, x, y, r);
  light.addColorStop(0, 'rgba(255, 210, 140, 0.10)');
  light.addColorStop(1, 'rgba(255, 210, 140, 0)');
  g.fillStyle = light;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function needle(g, x, y, r, angle, width = 3, colour = NEEDLE) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = colour;
  g.shadowColor = colour;
  g.shadowBlur = 6;
  g.beginPath();
  g.moveTo(-width, 0);
  g.lineTo(0, -r);
  g.lineTo(width, 0);
  g.lineTo(0, r * 0.18);
  g.closePath();
  g.fill();
  g.restore();
  g.fillStyle = '#555c64';
  g.beginPath();
  g.arc(x, y, Math.max(3, r * 0.08), 0, Math.PI * 2);
  g.fill();
}

function label(g, text, x, y, size, colour = LIT, align = 'center') {
  g.fillStyle = colour;
  g.font = `600 ${size}px "Trebuchet MS", sans-serif`;
  g.textAlign = align;
  g.textBaseline = 'middle';
  g.fillText(text, x, y);
}

/** Ticks round a dial from `a0` to `a1` radians, `n` majors, with optional labels. */
function ticks(g, x, y, r, a0, a1, n, labels, minor = 1) {
  g.strokeStyle = LIT;
  for (let i = 0; i <= n * minor; i += 1) {
    const a = a0 + ((a1 - a0) * i) / (n * minor);
    const major = i % minor === 0;
    g.lineWidth = major ? 2 : 1;
    const inner = r * (major ? 0.78 : 0.86);
    g.beginPath();
    g.moveTo(x + Math.sin(a) * inner, y - Math.cos(a) * inner);
    g.lineTo(x + Math.sin(a) * r * 0.94, y - Math.cos(a) * r * 0.94);
    g.stroke();
    if (major && labels) label(g, labels[i / minor], x + Math.sin(a) * r * 0.6, y - Math.cos(a) * r * 0.6, Math.round(r * 0.2));
  }
}

/** Airspeed in knots, 0 to 240, with the white (stall) and red (never-exceed) arcs. */
export function drawAirspeed(g, x, y, r, read) {
  bezel(g, x, y, r);
  const a0 = -Math.PI * 0.8;
  const a1 = Math.PI * 0.8;
  const angle = (kt) => a0 + ((a1 - a0) * Math.min(240, Math.max(0, kt))) / 240;
  g.lineWidth = r * 0.07;
  for (const [from, to, colour] of [[60, 110, '#e8e8e8'], [100, 190, '#3fcf6a'], [190, 214, '#ffc23d'], [214, 240, WARN]]) {
    g.strokeStyle = colour;
    g.beginPath();
    g.arc(x, y, r * 0.9, angle(from) - Math.PI / 2, angle(to) - Math.PI / 2);
    g.stroke();
  }
  ticks(g, x, y, r, a0, a1, 6, ['0', '40', '80', '120', '160', '200', '240'], 2);
  label(g, 'KNOTS', x, y + r * 0.35, Math.round(r * 0.14), '#b9a986');
  needle(g, x, y, r * 0.82, angle(read.speedKt));
  glow(g, x, y, r);
}

/** Attitude indicator: sky and ground behind a fixed wing symbol, rolling and pitching with the aircraft. */
export function drawAttitude(g, x, y, r, read) {
  bezel(g, x, y, r);
  g.save();
  g.beginPath();
  g.arc(x, y, r * 0.95, 0, Math.PI * 2);
  g.clip();
  g.translate(x, y);
  g.rotate(-read.bank);
  const shift = (read.pitch * 180) / Math.PI * (r / 40);
  g.fillStyle = '#3b8fd6';
  g.fillRect(-r * 2, -r * 2 + shift, r * 4, r * 2);
  g.fillStyle = '#8a5a2e';
  g.fillRect(-r * 2, shift, r * 4, r * 2);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-r * 2, shift);
  g.lineTo(r * 2, shift);
  g.stroke();
  for (const deg of [-20, -10, 10, 20]) {
    const yy = shift - deg * (r / 40);
    const w = r * (Math.abs(deg) === 10 ? 0.25 : 0.4);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-w, yy);
    g.lineTo(w, yy);
    g.stroke();
  }
  g.restore();
  g.strokeStyle = '#ffb02e';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(x - r * 0.55, y);
  g.lineTo(x - r * 0.18, y);
  g.lineTo(x - r * 0.08, y + r * 0.1);
  g.moveTo(x + r * 0.55, y);
  g.lineTo(x + r * 0.18, y);
  g.lineTo(x + r * 0.08, y + r * 0.1);
  g.stroke();
  g.fillStyle = '#ffb02e';
  g.beginPath();
  g.arc(x, y, 3, 0, Math.PI * 2);
  g.fill();
  glow(g, x, y, r);
}

/** Altimeter: long hand hundreds of feet, short hand thousands, and a drum readout. */
export function drawAltimeter(g, x, y, r, read) {
  bezel(g, x, y, r);
  ticks(g, x, y, r, 0, Math.PI * 2 * 0.9, 9, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'], 5);
  const ft = Math.max(0, read.altitudeFt);
  g.fillStyle = '#0b0d10';
  g.fillRect(x - r * 0.34, y + r * 0.22, r * 0.68, r * 0.26);
  label(g, String(Math.round(ft)).padStart(5, '0'), x, y + r * 0.35, Math.round(r * 0.2), '#ffffff');
  needle(g, x, y, r * 0.5, ((ft / 10000) % 1) * Math.PI * 2, 4.5, LIT);
  needle(g, x, y, r * 0.84, ((ft / 1000) % 1) * Math.PI * 2, 2.5);
  label(g, 'FT', x, y - r * 0.3, Math.round(r * 0.14), '#b9a986');
  glow(g, x, y, r);
}

/** Heading indicator: a compass card that turns under a fixed aircraft symbol. */
export function drawHeading(g, x, y, r, read) {
  bezel(g, x, y, r);
  g.save();
  g.translate(x, y);
  g.rotate((-read.heading * Math.PI) / 180);
  g.strokeStyle = LIT;
  for (let d = 0; d < 360; d += 10) {
    const a = (d * Math.PI) / 180;
    const major = d % 30 === 0;
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(Math.sin(a) * r * (major ? 0.74 : 0.82), -Math.cos(a) * r * (major ? 0.74 : 0.82));
    g.lineTo(Math.sin(a) * r * 0.92, -Math.cos(a) * r * 0.92);
    g.stroke();
    if (major) {
      const text = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[d] ?? String(d / 10);
      g.save();
      g.translate(Math.sin(a) * r * 0.58, -Math.cos(a) * r * 0.58);
      g.rotate(a);
      label(g, text, 0, 0, Math.round(r * (text.length === 1 && 'NESW'.includes(text) ? 0.22 : 0.16)), text === 'N' ? WARN : LIT);
      g.restore();
    }
  }
  g.restore();
  g.fillStyle = '#ffb02e';
  g.beginPath();
  g.moveTo(x, y - r * 0.32);
  g.lineTo(x + r * 0.07, y + r * 0.12);
  g.lineTo(x + r * 0.3, y + r * 0.2);
  g.lineTo(x + r * 0.3, y + r * 0.26);
  g.lineTo(x, y + r * 0.2);
  g.lineTo(x - r * 0.3, y + r * 0.26);
  g.lineTo(x - r * 0.3, y + r * 0.2);
  g.lineTo(x - r * 0.07, y + r * 0.12);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffb02e';
  g.beginPath();
  g.moveTo(x, y - r * 0.96);
  g.lineTo(x - 6, y - r * 0.82);
  g.lineTo(x + 6, y - r * 0.82);
  g.fill();
  glow(g, x, y, r);
}

/** A small quarter-arc gauge, used for fuel and throttle. */
export function drawSmallGauge(g, x, y, r, value, title, warnBelow = -1) {
  bezel(g, x, y, r);
  const a0 = -Math.PI * 0.75;
  const a1 = Math.PI * 0.75;
  g.lineWidth = r * 0.12;
  g.strokeStyle = '#2a3038';
  g.beginPath();
  g.arc(x, y, r * 0.78, a0 - Math.PI / 2, a1 - Math.PI / 2);
  g.stroke();
  const colour = value < warnBelow ? WARN : '#3fcf6a';
  g.strokeStyle = colour;
  g.beginPath();
  g.arc(x, y, r * 0.78, a0 - Math.PI / 2, a0 + (a1 - a0) * Math.max(0, Math.min(1, value)) - Math.PI / 2);
  g.stroke();
  needle(g, x, y, r * 0.7, a0 + (a1 - a0) * Math.max(0, Math.min(1, value)), 2.5);
  label(g, title, x, y + r * 0.55, Math.round(r * 0.26), '#b9a986');
  glow(g, x, y, r);
}
