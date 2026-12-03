// Monsoon GP — car physics. One step function serves the player and the AI:
// the caller supplies { throttle 0..1, brake 0..1, steer -1..1, drift } and
// the step moves the car, applies grip/drift/off-track rules, and resolves
// simple circle collisions between cars.

import { PHYS } from './config.js';
import { TRACK, nearest, onBoostPad } from './track.js';

export function stepCar(car, input, dt, cars) {
  const prevS = car.s;
  // Steering authority falls as speed rises.
  const speedAbs = Math.abs(car.speed);
  const speedFrac = Math.min(1, speedAbs / PHYS.maxSpeed);
  const steerRate = PHYS.steerMax + (PHYS.steerMin - PHYS.steerMax) * speedFrac;
  car.angle += input.steer * steerRate * dt * (car.speed >= 0 ? 1 : -1) * Math.min(1, 0.25 + speedFrac);

  // Longitudinal.
  const near = nearest(car.x, car.y, car.hint);
  car.hint = near.i;
  car.s = near.s;
  car.offTrack = near.dist > 55;
  const top = car.offTrack ? PHYS.maxSpeed * PHYS.offTrackDrag : PHYS.maxSpeed;
  const boost = onBoostPad(car.s) && car.speed > 60;
  car.boosting = boost;
  const cap = boost ? PHYS.boostMax : top;
  if (input.throttle > 0) {
    car.speed += (PHYS.accel + (boost ? PHYS.boostAccel : 0)) * input.throttle * dt;
  }
  if (input.brake > 0) {
    car.speed -= PHYS.brake * input.brake * dt;
    if (car.speed < 0 && speedAbs < 40) car.speed = Math.max(car.speed, -PHYS.reverseMax);
  }
  // Drag + rolling resistance; grass drags harder.
  const drag = car.offTrack ? 0.9 : 0.22;
  car.speed -= car.speed * drag * dt;
  if (car.speed > cap) car.speed = Math.max(cap, car.speed - 900 * dt);
  if (car.speed < -PHYS.reverseMax) car.speed = -PHYS.reverseMax;
  if (Math.abs(car.speed) < 4 && input.throttle === 0) car.speed = 0;

  // Lateral slide: handbrake cuts grip, so the car keeps sliding sideways
  // and leaves skid marks (particles.js reads car.drifting).
  car.drifting = input.drift && speedAbs > 120;
  const grip = car.drifting ? PHYS.driftGrip : car.offTrack ? PHYS.offTrackGrip : PHYS.grip;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  // Decompose velocity into forward + lateral, damp the lateral part.
  const fwdVx = fx * car.speed;
  const fwdVy = fy * car.speed;
  const latDecay = Math.exp(-grip * dt);
  car.vx = (car.vx - fwdVx) * latDecay + fwdVx;
  car.vy = (car.vy - fwdVy) * latDecay + fwdVy;
  // While drifting, the nose keeps turning into the slide a little.
  if (car.drifting) car.angle += input.steer * 0.9 * dt;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Collisions: push overlapping cars apart, swap a little speed.
  for (const other of cars) {
    if (other === car) continue;
    const dx = other.x - car.x;
    const dy = other.y - car.y;
    const d = Math.hypot(dx, dy);
    const min = PHYS.carRadius * 2 - 2;
    if (d > 0.01 && d < min) {
      const push = (min - d) / 2;
      const nx = dx / d;
      const ny = dy / d;
      car.x -= nx * push;
      car.y -= ny * push;
      other.x += nx * push;
      other.y += ny * push;
      const avg = (car.speed + other.speed) / 2;
      car.speed = avg * 0.96;
      other.speed = avg * 0.96;
    }
  }
}
