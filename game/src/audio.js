// Sound, all synthesised with WebAudio: the engine's drone rises with throttle, wind rises with
// airspeed, chimes for rings and deliveries, a buzzer for the stall horn and a thump for a crash.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engine = null;
  let engineGain = null;
  let filter = null;
  let wind = null;
  let windGain = null;
  let muted = false;

  /** Audio can only start after a user gesture; call this from the first key or click. */
  function unlock() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return;
    }
    const AudioContext = window.AudioContext || window.webkitAudioContext;
    if (!AudioContext) return;
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);

    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 400;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(master);
    engine.start();

    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i += 1) {
      last = last * 0.97 + (Math.random() * 2 - 1) * 0.03;
      data[i] = last * 6;
    }
    wind = ctx.createBufferSource();
    wind.buffer = buffer;
    wind.loop = true;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    wind.connect(windGain).connect(master);
    wind.start();
  }

  /** Follow the aircraft every frame. */
  function update(throttle, speed, engineOn, active) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const on = active && engineOn;
    engine.frequency.setTargetAtTime(48 + throttle * 70, t, 0.15);
    filter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.2);
    engineGain.gain.setTargetAtTime(on ? 0.08 + throttle * 0.1 : 0, t, 0.2);
    windGain.gain.setTargetAtTime(active ? Math.min(0.25, speed / 400) : 0, t, 0.3);
  }

  function tone(freq, start, length, type = 'sine', volume = 0.25) {
    if (!ctx) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    const t = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    osc.connect(gain).connect(master);
    osc.start(t);
    osc.stop(t + length + 0.05);
  }

  return {
    unlock,
    update,
    ring() { tone(880, 0, 0.3); tone(1320, 0.08, 0.4); },
    clip() { tone(160, 0, 0.3, 'square', 0.2); },
    delivered() { tone(660, 0, 0.25); tone(990, 0.1, 0.25); tone(1320, 0.2, 0.4); },
    stall() { tone(420, 0, 0.35, 'square', 0.12); },
    touchdown() { tone(90, 0, 0.25, 'triangle', 0.35); },
    crash() { tone(70, 0, 0.9, 'sawtooth', 0.4); tone(45, 0.05, 1.2, 'square', 0.3); },
    win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.5, 'triangle', 0.22)); },
    lose() { [392, 330, 262].forEach((f, i) => tone(f, i * 0.18, 0.5, 'triangle', 0.22)); },
    click() { tone(720, 0, 0.08, 'sine', 0.15); },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
  };
}
