// Monsoon GP — cars. A car is a small state bag; drawing picks a silhouette
// by body type so the eight cars read apart at a glance.

import { PHYS } from './config.js';
import { TRACK } from './track.js';

export function makeCar(driver, gridSlot) {
  return {
    name: driver.name,
    car: driver.car,
    color: driver.color,
    body: driver.body,
    skill: driver.skill,
    player: !!driver.player,
    gridSlot,
    x: 0, y: 0, angle: 0,
    speed: 0,
    vx: 0, vy: 0, // lateral velocity, for drift slide
    s: 0, // distance along the track (wraps at the start line)
    u: 0, // unwrapped distance: grows forever, drives lap logic
    prevS: 0, // s on the previous frame, for unwrap
    hint: -1, // last nearest-sample index
    lap: 1,
    nextCp: 1, // next checkpoint index (1..CHECKPOINTS, 0 = start line)
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    totalTime: 0,
    finished: false,
    finishTime: null,
    position: gridSlot + 1,
    offTrack: false,
    boosting: false,
    drifting: false,
    progress: 0, // lap-1 * length + s, for position ranking
  };
}

// Place the car on the grid: two columns behind the start line, slot 0 at the
// front. Returns the placed car.
export function placeOnGrid(car, track, slot) {
  const col = slot % 2;
  const row = Math.floor(slot / 2);
  const back = 26 + row * 44; // px behind the start line
  const s = track.length - back;
  const i = Math.round((s / track.length) * track.count) % track.count;
  const [px, py] = track.pts[i];
  const [tx, ty] = track.tangents[i];
  const side = col === 0 ? -1 : 1;
  car.x = px - ty * 26 * side;
  car.y = py + tx * 26 * side;
  car.angle = Math.atan2(ty, tx);
  car.s = s;
  car.hint = i;
  car.speed = 0;
  car.vx = 0;
  car.vy = 0;
  return car;
}

// Place a car at a fraction of the lap (used by shot staging + AI testing).
export function placeAtFraction(car, track, frac, lateral = 0) {
  const s = frac * track.length;
  const i = Math.round((s / track.length) * track.count) % track.count;
  const [px, py] = track.pts[i];
  const [tx, ty] = track.tangents[i];
  car.x = px - ty * lateral;
  car.y = py + tx * lateral;
  car.angle = Math.atan2(ty, tx);
  car.s = s;
  car.hint = i;
  return car;
}

function bodyPath(ctx, body, len, wid) {
  const l = len / 2;
  const w = wid / 2;
  ctx.beginPath();
  if (body === 'hatch') {
    ctx.moveTo(-l, -w + 3);
    ctx.lineTo(l - 8, -w);
    ctx.quadraticCurveTo(l, -w + 2, l, 0);
    ctx.quadraticCurveTo(l, w - 2, l - 8, w);
    ctx.lineTo(-l, w - 3);
    ctx.quadraticCurveTo(-l - 3, 0, -l, -w + 3);
  } else if (body === 'coupe') {
    ctx.moveTo(-l + 2, -w + 2);
    ctx.quadraticCurveTo(0, -w - 2, l - 4, -w + 4);
    ctx.quadraticCurveTo(l + 2, 0, l - 4, w - 4);
    ctx.quadraticCurveTo(0, w + 2, -l + 2, w - 2);
    ctx.quadraticCurveTo(-l - 2, 0, -l + 2, -w + 2);
  } else if (body === 'wagon') {
    ctx.moveTo(-l, -w + 4);
    ctx.lineTo(-l + 4, -w);
    ctx.lineTo(l - 6, -w);
    ctx.quadraticCurveTo(l, -w + 3, l, 0);
    ctx.quadraticCurveTo(l, w - 3, l - 6, w);
    ctx.lineTo(-l + 4, w);
    ctx.lineTo(-l, w - 4);
    ctx.closePath();
  } else { // pickup: cab + open bed
    ctx.moveTo(-l, -w + 3);
    ctx.lineTo(-l + 10, -w);
    ctx.lineTo(l - 4, -w);
    ctx.quadraticCurveTo(l, -w + 3, l, 0);
    ctx.quadraticCurveTo(l, w - 3, l - 4, w);
    ctx.lineTo(-l + 10, w);
    ctx.lineTo(-l, w - 3);
    ctx.closePath();
  }
  ctx.closePath();
}

export function drawCar(ctx, car) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath();
  ctx.ellipse(2, 3, 19, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  // Body.
  bodyPath(ctx, car.body, 36, 19);
  ctx.fillStyle = car.color;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = car.player ? '#fef08a' : 'rgba(0,0,0,0.45)';
  ctx.stroke();
  // Cabin / windshield.
  ctx.fillStyle = 'rgba(15,23,42,0.85)';
  if (car.body === 'pickup') {
    ctx.fillRect(-12, -6.5, 10, 13); // cab
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(2, -6.5, 12, 13); // bed
  } else {
    ctx.beginPath();
    ctx.roundRect(-8, -6.5, 13, 13, 3);
    ctx.fill();
  }
  // Player stripe so the player's car is findable in the pack.
  if (car.player) {
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-16, -2, 30, 4);
  }
  // Headlights.
  ctx.fillStyle = '#fef9c3';
  ctx.fillRect(16, -7, 2.5, 3);
  ctx.fillRect(16, 4, 2.5, 3);
  ctx.restore();
  // Name tag above AI cars, on a dark pill so it reads over the tarmac.
  if (!car.player) {
    ctx.save();
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(car.name).width + 8;
    ctx.fillStyle = 'rgba(2,6,23,0.65)';
    ctx.beginPath();
    ctx.roundRect(car.x - w / 2, car.y - 27, w, 14, 7);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name, car.x, car.y - 17);
    ctx.restore();
  }
}
