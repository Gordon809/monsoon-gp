// Monsoon GP — screenshot staging. Each shot sets up one deterministic
// scene from the spec so the screenshots are real renders of the game code:
// 1 grid + start lights, 2 hairpin pack, 3 boost straight, 4 results.
// Staged cars do not simulate; the loop only renders them (plus rain).

import { TRACK, pointAt, indexAt } from './track.js';
import { placeAtFraction } from './car.js';
import { PHASE } from './race.js';

function baseLap(c, lap, frac, lapTimes) {
  c.lap = lap;
  c.lapTimes = [...lapTimes];
  c.bestLap = Math.min(...lapTimes);
  c.lapStart = 0;
  c.u = (lap - 1) * TRACK.length + frac * TRACK.length;
  c.prevS = c.s;
  c.totalTime = 0;
  c.finished = false;
}

export function stageShot(g, n) {
  const { cars, race, particles, player } = g;
  if (n === 1) {
    // Cover: the grid under the start lights, all 8 cars on the straight.
    race.phase = PHASE.COUNTDOWN;
    race.countdownT = 2.1; // all three red lights lit, GO a blink away
    race.lights = 3;
    race.raceT = 0;
    cars.forEach((c) => { c.speed = 0; });
    return;
  }
  if (n === 2) {
    // Mid-race: the pack cornering through the hairpin on lap 2, skid marks
    // on the tarmac, spray in the rain.
    race.phase = PHASE.RACING;
    race.raceT = 42.5;
    cars.forEach((c, i) => {
      const frac = 0.545 + (i % 4) * 0.012 - Math.floor(i / 4) * 0.02;
      placeAtFraction(c, TRACK, frac, (i % 3 - 1) * 26);
      c.speed = 300 - i * 12;
      c.drifting = i % 2 === 0;
      c.nextCp = 5;
      baseLap(c, 2, frac, [21.4]);
      c.progress = c.u;
    });
    for (let k = 0; k < 26; k++) {
      const f = 0.528 + k * 0.0012;
      const idx = indexAt(f * TRACK.length);
      const [x, y] = pointAt(idx);
      particles.skids.push({ x1: x - 9, y1: y, x2: x + 9, y2: y + 5, life: 5 });
    }
    return;
  }
  if (n === 3) {
    // Boost straight: the player flat out over the cyan pads, flames out the
    // back, speed readout high, two rivals alongside.
    race.phase = PHASE.RACING;
    race.raceT = 12.8;
    cars.forEach((c, i) => {
      const frac = i === 0 ? 0.045 : 0.02 + i * 0.014;
      placeAtFraction(c, TRACK, frac, i === 0 ? 0 : (i % 2 === 0 ? -30 : 30));
      c.speed = i === 0 ? 640 : 520 - i * 10;
      c.boosting = i === 0;
      c.nextCp = 2;
      baseLap(c, 1, frac, []);
      c.progress = c.u;
    });
    player.position = 3;
    return;
  }
  // Shot 4: the results screen — player wins the 3-lap race.
  race.phase = PHASE.FINISHED;
  race.raceT = 63.4;
  cars.forEach((c, i) => {
    const frac = 0.985 + i * 0.004;
    placeAtFraction(c, TRACK, frac, (i % 3 - 1) * 24);
    c.speed = 120 - i * 10;
    baseLap(c, 3, frac, [21.5, 21.1, 20.8]);
    c.progress = c.u;
  });
  const order = ['Kancil', 'Srikandi', 'Garuda', 'Komodo', 'Elang', 'Cendrawasih', 'Banteng', 'Naga'];
  const totals = [63.4, 64.1, 65.8, 66.3, 67.9, 68.4, 70.2, 71.6];
  race.results = order.map((name, i) => {
    const c = cars.find((x) => x.name === name);
    return {
      name, car: c.car, color: c.color, player: c.player,
      position: i + 1, totalTime: totals[i], bestLap: 20.8 + i * 0.4,
      lapTimes: [21.5 + i * 0.3, 21.1 + i * 0.3, 20.8 + i * 0.3], finished: true,
    };
  });
}
