// Tuning for Tern Isles: the world's size, the Wren-2's flight numbers, fuel and damage, and the
// three sorties. Every other file reads its numbers from here.

/** Fixed simulation step, seconds. */
export const STEP = 1 / 60;

export const WORLD = {
  size: 7200,          // metres, square, centred on 0,0
  segments: 220,       // terrain grid cells per side
  seaLevel: 0,
  maxHeight: 520,
  seed: 7,
};

/** The four islands: centre, radius, peak height. The runways sit on flattened pads. */
export const ISLANDS = [
  { name: 'Gannet Key', x: -1300, z: 900, r: 1500, h: 1.0 },
  { name: 'Mount Orrin', x: 1500, z: -1200, r: 1600, h: 1.35 },
  { name: 'Port Wren', x: 1700, z: 1900, r: 950, h: 0.55 },
  { name: 'Lull Rock', x: -1800, z: -2000, r: 800, h: 0.7 },
];

/** Runways: centre, heading the runway points along (degrees, 0 = north / -z), length, width. */
export const RUNWAYS = [
  { name: 'Gannet Field', x: -1500, z: 1200, heading: 20, length: 900, width: 40 },
  { name: 'Port Wren Strip', x: 1650, z: 2050, heading: 290, length: 700, width: 34 },
];

export const PLANE = {
  name: 'Wren-2',
  mass: 1,
  maxThrust: 7,         // m/s² at full throttle
  drag: 0.00065,        // per (m/s)²
  stallSpeed: 34,       // m/s
  takeoffSpeed: 40,
  maxSpeed: 110,
  pitchRate: 1.05,      // rad/s at full authority
  rollRate: 2.3,
  yawRate: 0.45,
  throttleRate: 0.55,   // throttle units per second
  gearHeight: 1.6,      // metres from body centre to wheels
  groundFriction: 0.04,
  brake: 9,
};

export const FUEL = {
  capacity: 100,
  idleBurn: 0.08,       // units per second at zero throttle
  fullBurn: 0.42,       // extra units per second at full throttle
};

export const DAMAGE = {
  safeSink: 3.2,        // m/s touchdown sink rate with no damage
  crashSink: 8.5,       // m/s and above: wrecked
  safeBank: 0.26,       // radians at touchdown
  ringClip: 18,         // damage for clipping a ring's frame
  grass: 1.6,           // multiplier for touching down off the runway
};

export const RING = { radius: 26, tube: 2.6 };

/** The sorties, in the order the title screen lists them. */
export const MISSIONS = [
  {
    id: 'rings',
    title: 'Lantern Run',
    brief: 'Thread the lantern rings round Mount Orrin before the dusk bell. Clip a frame and it costs you.',
    goal: 'Fly through 8 rings in order',
    timeLimit: 210,
    fuel: 70,
    start: { x: -200, y: 210, z: -2500, heading: 102, speed: 62, throttle: 0.6 },
    rings: [
      [726, 210, -2306], [1717, 270, -2431], [2483, 300, -1888], [2795, 260, -1087],
      [2384, 280, -316], [1605, 260, -5], [783, 230, -176], [419, 200, -807],
    ],
  },
  {
    id: 'drop',
    title: 'Medicine Drop',
    brief: 'Take off from Gannet Field and drop a crate on each flare-lit village. Watch your fuel.',
    goal: 'Drop 3 crates on the flares',
    timeLimit: 300,
    fuel: 80,
    start: { runway: 0, throttle: 0 },
    targets: [[-700, 0, 300], [-2100, 0, 700], [-1200, 0, 1900]],
    crates: 5,
    hitRadius: 45,
  },
  {
    id: 'landing',
    title: 'Last Light Landing',
    brief: 'Fuel is low after a long ferry. Find Port Wren Strip and put her down gently.',
    goal: 'Land on Port Wren Strip',
    timeLimit: 240,
    fuel: 22,
    start: { x: -300, y: 380, z: 2900, heading: 85, speed: 64, throttle: 0.45 },
    runway: 1,
  },
];

export const BEST_KEY = 'tern-isles-best';
