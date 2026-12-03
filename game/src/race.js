// Monsoon GP — race state machine: menu, 3-2-1-GO lights, racing, finish,
// results. Lap counting needs every checkpoint in order, so cutting the
// track cannot skip a lap. Positions come from total progress along the loop.
//
// Distance along the track wraps at the start line, so each car keeps an
// unwrapped distance `u` (grows forever through the laps) and all lap /
// checkpoint gates are tested against `u`, never against the wrapped `s`.

import { LAPS, CHECKPOINTS } from './config.js';
import { TRACK } from './track.js';

export const PHASE = {
  MENU: 'menu',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  FINISHED: 'finished',
};

export function makeRace() {
  return {
    phase: PHASE.MENU,
    countdownT: 0, // seconds into the countdown
    raceT: 0, // seconds since GO
    lights: 0, // 0..3 red lights lit during countdown
    finishedCount: 0,
    results: null, // filled at finish: [{ car, totalTime, bestLap, lapTimes }]
  };
}

// Distance of checkpoint k (1..CHECKPOINTS-1) inside one lap. The start line
// itself is the final gate (nextCp === 0).
export function checkpointS(k) {
  return (k / CHECKPOINTS) * TRACK.length;
}

export function startCountdown(race) {
  race.phase = PHASE.COUNTDOWN;
  race.countdownT = 0;
  race.raceT = 0;
  race.lights = 0;
  race.finishedCount = 0;
  race.results = null;
}

export function updateRace(race, cars, dt) {
  if (race.phase === PHASE.COUNTDOWN) {
    race.countdownT += dt;
    race.lights = Math.min(3, Math.floor(race.countdownT / 0.7) + 1);
    if (race.countdownT >= 2.4) {
      race.phase = PHASE.RACING;
      for (const c of cars) c.lapStart = 0;
    }
    return;
  }
  if (race.phase !== PHASE.RACING && race.phase !== PHASE.FINISHED) return;
  race.raceT += dt;

  for (const car of cars) {
    if (car.finished) continue;
    // Unwrap s into u: a jump of more than half a lap means the start line.
    let ds = car.s - car.prevS;
    if (ds < -TRACK.length / 2) ds += TRACK.length;
    else if (ds > TRACK.length / 2) ds -= TRACK.length;
    if (Math.abs(ds) < 200) car.u += ds; // ignore teleport-sized jumps
    car.prevS = car.s;

    // Next gate in unwrapped space.
    const lapBase = (car.lap - 1) * TRACK.length;
    const gateU = lapBase + (car.nextCp === 0 ? TRACK.length : checkpointS(car.nextCp));
    if (car.u >= gateU) {
      if (car.nextCp === 0) {
        // Lap complete.
        const lapTime = race.raceT - car.lapStart;
        car.lapTimes.push(lapTime);
        if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
        car.lap += 1;
        car.lapStart = race.raceT;
        car.nextCp = 1;
        if (car.lap > LAPS) {
          car.finished = true;
          car.finishTime = race.raceT;
          car.totalTime = race.raceT;
          race.finishedCount += 1;
        }
      } else {
        car.nextCp += 1;
        if (car.nextCp >= CHECKPOINTS) car.nextCp = 0;
      }
    }
    car.totalTime = race.raceT;
    car.progress = car.u;
  }

  // Positions: finished cars first by finish time, then by progress.
  const ranked = [...cars].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.progress - a.progress;
  });
  ranked.forEach((c, i) => { c.position = i + 1; });

  // The race ends when the player finishes, or when everyone finishes.
  const player = cars.find((c) => c.player);
  if ((player && player.finished) || race.finishedCount >= cars.length) {
    if (race.phase !== PHASE.FINISHED) {
      race.phase = PHASE.FINISHED;
      race.results = ranked.map((c) => ({
        name: c.name,
        car: c.car,
        color: c.color,
        player: c.player,
        position: c.position,
        totalTime: c.finished ? c.finishTime : c.totalTime,
        bestLap: c.bestLap,
        lapTimes: [...c.lapTimes],
        finished: c.finished,
      }));
    }
  }
}

export function resetRace(race, cars, placeOnGrid) {
  cars.forEach((c) => {
    placeOnGrid(c, TRACK, c.gridSlot);
    c.lap = 1;
    c.nextCp = 1;
    c.lapStart = 0;
    c.lapTimes = [];
    c.bestLap = null;
    c.totalTime = 0;
    c.finished = false;
    c.finishTime = null;
    c.u = c.s - TRACK.length; // behind the line: negative until GO
    c.prevS = c.s;
    c.progress = c.u;
    c.position = c.gridSlot + 1;
  });
  race.phase = PHASE.MENU;
  race.countdownT = 0;
  race.raceT = 0;
  race.lights = 0;
  race.finishedCount = 0;
  race.results = null;
}

export function fmtTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.---';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}
