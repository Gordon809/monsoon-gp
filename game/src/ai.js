// Monsoon GP — AI drivers. Each AI aims at a point on the racing line ahead
// of it, brakes for corners, and carries a per-driver skill factor plus a
// little wobble so the field does not drive in a perfect train. A light
// rubber-band keeps the pack close without feeling fake.

import { PHYS } from './config.js';
import { TRACK, pointAt, tangentAt, indexAt } from './track.js';

export function makeAi(driver, seed) {
  return {
    skill: driver.skill,
    // Wobble phase so each driver picks a slightly different line.
    wobble: seed * Math.PI * 2,
    wobbleAmp: 6 + (seed % 5) * 3,
    lookBase: 150,
  };
}

// Returns { throttle, brake, steer, drift } for this car this frame.
export function aiInput(car, ai, dt, time, playerProgress) {
  const speedAbs = Math.abs(car.speed);
  // Look further ahead the faster we go.
  const look = ai.lookBase + speedAbs * 0.55;
  const aheadS = car.s + look;
  const idx = indexAt(aheadS);
  let [tx, ty] = pointAt(idx);
  // Wobble across the track width for a personal racing line.
  const [gx, gy] = tangentAt(idx);
  const wob = Math.sin(time * 0.7 + ai.wobble) * ai.wobbleAmp;
  tx += -gy * wob;
  ty += gx * wob;

  const dx = tx - car.x;
  const dy = ty - car.y;
  const targetAngle = Math.atan2(dy, dx);
  let diff = targetAngle - car.angle;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  const steer = Math.max(-1, Math.min(1, diff * 2.2));

  // Corner ahead? Sample the racing line further out: if the direction
  // changes sharply, brake before the corner.
  const farIdx = indexAt(car.s + look * 2.2);
  const [fTx, fTy] = tangentAt(farIdx);
  const [nTx, nTy] = tangentAt(indexAt(car.s + 30));
  const turn = Math.abs(fTx * nTy - fTy * nTx); // |sin(angle between)|
  const cornerSpeed = 540 - turn * 620; // tighter corner -> slower
  // Rubber-band: a touch faster when behind the player, slower when ahead.
  const gap = playerProgress - car.progress;
  const band = Math.max(-0.03, Math.min(0.04, gap / TRACK.length * 0.9));
  const target = Math.min(PHYS.maxSpeed * ai.skill * (1 + band), Math.max(150, cornerSpeed));

  let throttle = 0;
  let brake = 0;
  if (car.speed < target) throttle = 1;
  else if (car.speed > target + 25) brake = 0.7;
  // Never reverse; if we are somehow facing the wrong way, just steer.
  if (car.speed < -10) throttle = 0.4;
  const drift = Math.abs(diff) > 0.9 && speedAbs > 260;
  return { throttle, brake, steer, drift };
}
