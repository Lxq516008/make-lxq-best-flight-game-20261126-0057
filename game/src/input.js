// Keyboard and mouse. Flying: W/S or arrows pitch, A/D or arrows roll, Q/E rudder, Shift/Ctrl
// (or R/F, or the mouse wheel) throttle, hold the left mouse button to steer toward the cursor.
// Space drops a crate, B brakes, C swaps chase and cockpit view, P pauses, M mutes.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';
export const ACTION_CAMERA = 'camera';
export const ACTION_DROP = 'drop';
export const ACTION_MUTE = 'mute';
export const ACTION_BACK = 'back';
export const ACTION_PICK = 'pick';

export function createInput(canvas) {
  const held = new Set();
  const actions = [];
  const mouse = { x: 0, y: 0, down: false, nx: 0, ny: 0, clicked: null };
  let wheel = 0;

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    held.add(event.code);
    const map = {
      Enter: ACTION_CONFIRM, Space: ACTION_DROP, KeyP: ACTION_PAUSE, Escape: ACTION_BACK,
      KeyC: ACTION_CAMERA, KeyM: ACTION_MUTE,
    };
    if (map[event.code]) actions.push({ type: map[event.code] });
    if (event.code === 'Digit1' || event.code === 'Digit2' || event.code === 'Digit3') actions.push({ type: ACTION_PICK, value: Number(event.code.slice(5)) - 1 });
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.code)) event.preventDefault();
  });
  window.addEventListener('keyup', (event) => held.delete(event.code));
  window.addEventListener('blur', () => held.clear());

  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = event.clientX - rect.left;
    mouse.y = event.clientY - rect.top;
    mouse.nx = (mouse.x / rect.width) * 2 - 1;
    mouse.ny = (mouse.y / rect.height) * 2 - 1;
  });
  canvas.addEventListener('mousedown', (event) => {
    if (event.button !== 0) return;
    mouse.down = true;
    const rect = canvas.getBoundingClientRect();
    mouse.clicked = { x: event.clientX - rect.left, y: event.clientY - rect.top };
  });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  canvas.addEventListener('wheel', (event) => { wheel += Math.sign(event.deltaY); event.preventDefault(); }, { passive: false });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  const any = (...codes) => codes.some((code) => held.has(code));

  /** The stick, rudder, throttle and brake for this frame, each -1..1 (brake a boolean). */
  function controls() {
    let pitch = (any('KeyS', 'ArrowDown') ? 1 : 0) - (any('KeyW', 'ArrowUp') ? 1 : 0);
    let roll = (any('KeyD', 'ArrowRight') ? 1 : 0) - (any('KeyA', 'ArrowLeft') ? 1 : 0);
    const yaw = (any('KeyE') ? 1 : 0) - (any('KeyQ') ? 1 : 0);
    const throttle = (any('ShiftLeft', 'ShiftRight', 'KeyR') ? 1 : 0) - (any('ControlLeft', 'ControlRight', 'KeyF') ? 1 : 0);
    // Each wheel notch moves the throttle lever by a twentieth.
    const throttleStep = -wheel * 0.05;
    wheel = 0;
    if (mouse.down) {
      // Mouse flying: the cursor's offset from the centre is the stick, with a small dead zone.
      const dz = (v) => (Math.abs(v) < 0.06 ? 0 : Math.max(-1, Math.min(1, (v - Math.sign(v) * 0.06) * 2.2)));
      roll = roll || dz(mouse.nx);
      pitch = pitch || dz(mouse.ny);
    }
    return { pitch, roll, yaw, throttle, throttleStep, brake: any('KeyB') };
  }

  /** Actions since the last call (key presses and clicks), oldest first. */
  function drain() {
    const out = actions.splice(0);
    if (mouse.clicked) {
      out.push({ type: 'click', x: mouse.clicked.x, y: mouse.clicked.y });
      mouse.clicked = null;
    }
    return out;
  }

  return { controls, drain, mouse };
}
