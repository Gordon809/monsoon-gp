// Monsoon GP — shared constants: world, track shape, drivers, physics.
// All tuning numbers live here so the other modules stay small and single-purpose.

export const WORLD = { w: 2400, h: 1600 };
export const LAPS = 3;
export const TRACK_WIDTH = 110; // full width of the tarmac, px
export const CHECKPOINTS = 8; // checkpoints per lap, evenly spaced along the centreline

// Closed coastal loop "Lingkar Pesisir", clockwise from the start/finish straight.
// Long bottom straight, fast right-hand sweepers, a hairpin top-left, an S-chicane,
// and a tight 90° back onto the straight. Catmull-Rom smooths these in track.js.
export const TRACK_POINTS = [
  [420, 1330], [900, 1350], [1500, 1330], [1930, 1270], [2140, 1080],
  [2110, 780], [1960, 540], [1620, 380], [1180, 340], [860, 390],
  [620, 520], [700, 800], [560, 1030], [760, 1170], [560, 1280],
];

// Boost pads as fractions of lap distance (both on the main straight).
export const BOOST_PADS = [
  { at: 0.03, len: 0.025 },
  { at: 0.09, len: 0.025 },
];

// The 8-car grid. The player is Kancil in the teal hatchback "Kancil GT".
// skill scales top speed and cornering bravery; 1.0 is the player baseline.
export const DRIVERS = [
  { name: 'Kancil', car: 'Kancil GT', color: '#14b8a6', body: 'hatch', skill: 1.0, player: true },
  { name: 'Srikandi', car: 'Srikandi S1', color: '#e11d48', body: 'coupe', skill: 0.99 },
  { name: 'Garuda', car: 'Garuda GX', color: '#f59e0b', body: 'wagon', skill: 0.97 },
  { name: 'Komodo', car: 'Komodo K2', color: '#16a34a', body: 'pickup', skill: 0.96 },
  { name: 'Elang', car: 'Elang E3', color: '#2563eb', body: 'hatch', skill: 0.95 },
  { name: 'Cendrawasih', car: 'Cendrawasih C9', color: '#9333ea', body: 'coupe', skill: 0.94 },
  { name: 'Banteng', car: 'Banteng B4', color: '#dc2626', body: 'wagon', skill: 0.93 },
  { name: 'Naga', car: 'Naga N7', color: '#0891b2', body: 'pickup', skill: 0.92 },
];

// Player physics. Speeds are px/s; the world is 2400x1600 and a lap is ~6500 px,
// so a clean lap takes ~18-22 s and a 3-lap race about a minute.
export const PHYS = {
  accel: 430, // px/s^2
  brake: 780, // px/s^2
  reverseMax: 160, // px/s
  maxSpeed: 540, // px/s on tarmac
  steerMax: 2.7, // rad/s at low speed
  steerMin: 1.15, // rad/s at top speed
  grip: 3.4, // lateral velocity damping on tarmac
  driftGrip: 1.1, // lateral damping while handbraking
  offTrackDrag: 0.62, // top-speed factor on grass/gravel
  offTrackGrip: 2.0,
  boostAccel: 620, // extra px/s^2 on a boost pad
  boostMax: 660, // px/s cap while boosting
  carRadius: 17, // collision circle
};
