// Monsoon GP — particles. Rain streaks (screen space), spray behind cars on
// the wet track, skid marks (world space, fade slowly) and boost flames.
// Nothing here affects gameplay; it only makes speed readable.

import { mulberry32, range } from './random.js';

export function makeParticles() {
  const rng = mulberry32(777);
  const rain = [];
  for (let i = 0; i < 130; i++) {
    rain.push({ x: rng(), y: rng(), len: range(rng, 10, 22), speed: range(rng, 500, 800) });
  }
  return {
    rain,
    spray: [], // {x, y, vx, vy, life}
    skids: [], // {x1, y1, x2, y2, life} world-space tyre marks
    flames: [], // {x, y, life}
    prev: new Map(), // car -> last rear wheel positions for skid segments
  };
}

export function updateParticles(p, cars, dt, raining = true) {
  // Rain falls diagonally across the screen (positions are 0..1 fractions).
  for (const drop of p.rain) {
    drop.y += (drop.speed * dt) / 720;
    drop.x += (drop.speed * 0.18 * dt) / 1280;
    if (drop.y > 1.05) { drop.y = -0.05; drop.x = Math.random(); }
    if (drop.x > 1.05) drop.x = -0.05;
  }
  // Spray + skid marks from each moving car.
  for (const car of cars) {
    const speed = Math.abs(car.speed);
    if (speed > 140 && raining) {
      const bx = car.x - Math.cos(car.angle) * 16;
      const by = car.y - Math.sin(car.angle) * 16;
      for (let k = 0; k < 2; k++) {
        p.spray.push({
          x: bx + (Math.random() - 0.5) * 10,
          y: by + (Math.random() - 0.5) * 10,
          vx: -Math.cos(car.angle) * speed * 0.25 + (Math.random() - 0.5) * 60,
          vy: -Math.sin(car.angle) * speed * 0.25 + (Math.random() - 0.5) * 60,
          life: 0.5,
        });
      }
    }
    if (car.drifting && speed > 120) {
      const prev = p.prev.get(car);
      const wx = car.x - Math.cos(car.angle) * 14;
      const wy = car.y - Math.sin(car.angle) * 14;
      if (prev) {
        p.skids.push({ x1: prev.x, y1: prev.y, x2: wx, y2: wy, life: 5 });
        if (p.skids.length > 400) p.skids.shift();
      }
      p.prev.set(car, { x: wx, y: wy });
    } else {
      p.prev.delete(car);
    }
    if (car.boosting) {
      const bx = car.x - Math.cos(car.angle) * 20;
      const by = car.y - Math.sin(car.angle) * 20;
      p.flames.push({ x: bx + (Math.random() - 0.5) * 8, y: by + (Math.random() - 0.5) * 8, life: 0.25 });
    }
  }
  for (const s of p.spray) { s.x += s.vx * dt; s.y += s.vy * dt; s.life -= dt; }
  p.spray = p.spray.filter((s) => s.life > 0);
  for (const f of p.flames) f.life -= dt;
  p.flames = p.flames.filter((f) => f.life > 0);
  for (const k of p.skids) k.life -= dt * 0.2;
  p.skids = p.skids.filter((k) => k.life > 0);
}

export function drawParticles(ctx, p) {
  // Skid marks (world space).
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  for (const k of p.skids) {
    ctx.strokeStyle = `rgba(20,20,25,${Math.min(0.55, k.life * 0.12)})`;
    ctx.beginPath();
    ctx.moveTo(k.x1, k.y1);
    ctx.lineTo(k.x2, k.y2);
    ctx.stroke();
  }
  // Spray (world space).
  ctx.fillStyle = 'rgba(226,232,240,0.5)';
  for (const s of p.spray) {
    ctx.globalAlpha = Math.max(0, s.life * 1.4);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Boost flames (world space).
  for (const f of p.flames) {
    ctx.globalAlpha = Math.max(0, f.life * 3);
    ctx.fillStyle = '#fb923c';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(f.x, f.y, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

// Rain streaks, drawn in screen space after the camera transform is undone.
export function drawRain(ctx, p, w, h) {
  ctx.strokeStyle = 'rgba(203,213,225,0.4)';
  ctx.lineWidth = 1;
  for (const d of p.rain) {
    const x = d.x * w;
    const y = d.y * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - d.len * 0.18, y + d.len);
    ctx.stroke();
  }
}
