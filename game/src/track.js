// Monsoon GP — the track. A closed Catmull-Rom spline through the control
// points is sampled into a dense centreline (~1 sample per 8 px). Everything
// else — lap logic, AI racing line, off-track tests, boost pads, minimap —
// reads distances along that centreline, so there is one source of truth.

import { TRACK_POINTS, TRACK_WIDTH, BOOST_PADS, WORLD } from './config.js';
import { mulberry32, range } from './random.js';

const SAMPLE_STEP = 8; // px between centreline samples

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

function buildCentreline() {
  const pts = [];
  const n = TRACK_POINTS.length;
  for (let i = 0; i < n; i++) {
    const p0 = TRACK_POINTS[(i - 1 + n) % n];
    const p1 = TRACK_POINTS[i];
    const p2 = TRACK_POINTS[(i + 1) % n];
    const p3 = TRACK_POINTS[(i + 2) % n];
    const segLen = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
    const steps = Math.max(4, Math.round(segLen / SAMPLE_STEP));
    for (let k = 0; k < steps; k++) pts.push(catmullRom(p0, p1, p2, p3, k / steps));
  }
  // Cumulative distance along the loop, plus a unit tangent per sample.
  const cum = [0];
  for (let i = 1; i <= pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i % pts.length];
    cum.push(cum[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  const length = cum[pts.length];
  const tangents = pts.map((_, i) => {
    const a = pts[(i - 1 + pts.length) % pts.length];
    const b = pts[(i + 1) % pts.length];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const m = Math.hypot(dx, dy) || 1;
    return [dx / m, dy / m];
  });
  return { pts, cum, length, tangents, count: pts.length };
}

export const TRACK = buildCentreline();
export const HALF_WIDTH = TRACK_WIDTH / 2;

// Boost pads as sample-index ranges, resolved from the fractions in config.
export const PADS = BOOST_PADS.map((p) => {
  const s0 = p.at * TRACK.length;
  const s1 = s0 + p.len * TRACK.length;
  return { s0, s1, i0: Math.floor((s0 / TRACK.length) * TRACK.count), i1: Math.ceil((s1 / TRACK.length) * TRACK.count) };
});

// Sample index for a distance s along the loop (wraps).
export function indexAt(s) {
  const wrapped = ((s % TRACK.length) + TRACK.length) % TRACK.length;
  let lo = 0;
  let hi = TRACK.cum.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (TRACK.cum[mid] <= wrapped) lo = mid + 1;
    else hi = mid;
  }
  return Math.max(0, lo - 1) % TRACK.count;
}

// Nearest centreline sample to (x, y). `hint` is the car's last known index:
// search a window around it first (cheap, and stable lap-to-lap); fall back to
// a full scan when the car teleports (race start, shot staging).
export function nearest(x, y, hint = -1) {
  const { pts, count } = TRACK;
  let best = -1;
  let bestD = Infinity;
  const scan = (from, to) => {
    for (let k = from; k <= to; k++) {
      const i = ((k % count) + count) % count;
      const dx = pts[i][0] - x;
      const dy = pts[i][1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) { bestD = d; best = i; }
    }
  };
  if (hint >= 0) {
    scan(hint - 60, hint + 60);
    if (bestD < 120 * 120) {
      return { i: best, s: TRACK.cum[best], dist: Math.sqrt(bestD) };
    }
  }
  best = -1;
  bestD = Infinity;
  scan(0, count - 1);
  return { i: best, s: TRACK.cum[best], dist: Math.sqrt(bestD) };
}

export function pointAt(i) {
  return TRACK.pts[((i % TRACK.count) + TRACK.count) % TRACK.count];
}

export function tangentAt(i) {
  return TRACK.tangents[((i % TRACK.count) + TRACK.count) % TRACK.count];
}

// Is (x, y) on the tarmac? Distance to the centreline within half width.
export function onTrack(x, y, hint = -1) {
  return nearest(x, y, hint).dist <= HALF_WIDTH;
}

// Is distance s on a boost pad?
export function onBoostPad(s) {
  const wrapped = ((s % TRACK.length) + TRACK.length) % TRACK.length;
  return PADS.some((p) => wrapped >= p.s0 && wrapped <= p.s1);
}

// ---- trackside dressing: deterministic, seeded, placed once ----

function makeDecor() {
  const rng = mulberry32(20261203);
  const palms = [];
  const lights = [];
  const stands = [];
  let guard = 0;
  while (palms.length < 46 && guard++ < 800) {
    const x = range(rng, 60, WORLD.w - 60);
    const y = range(rng, 60, WORLD.h - 60);
    if (nearest(x, y).dist < HALF_WIDTH + 55) continue; // keep off the tarmac
    if (x > WORLD.w - 190) continue; // sea strip on the east edge
    palms.push({ x, y, r: range(rng, 0.8, 1.25), lean: range(rng, -0.3, 0.3) });
  }
  // Floodlight poles along the main straight and the top straight.
  for (let i = 0; i < 10; i++) {
    const s = (i / 10) * 0.16 * TRACK.length; // main straight
    const idx = indexAt(s);
    const [px, py] = pointAt(idx);
    const [tx, ty] = tangentAt(idx);
    const side = i % 2 === 0 ? 1 : -1;
    lights.push({ x: px - ty * (HALF_WIDTH + 26) * side, y: py + tx * (HALF_WIDTH + 26) * side });
  }
  // Grandstand blocks beside the start/finish straight.
  for (let k = 0; k < 3; k++) {
    const idx = indexAt((0.015 + k * 0.035) * TRACK.length);
    const [px, py] = pointAt(idx);
    const [tx, ty] = tangentAt(idx);
    stands.push({ x: px + ty * (HALF_WIDTH + 42), y: py - tx * (HALF_WIDTH + 42), angle: Math.atan2(ty, tx) });
  }
  return { palms, lights, stands };
}

export const DECOR = makeDecor();

// ---- drawing ----

function drawKerbs(ctx, cam) {
  // Red/white kerb dashes on the track edges through the corner zones only:
  // hairpin (fractions ~0.52-0.62), chicane (~0.72-0.82) and final 90° (~0.92-0.98).
  const zones = [[0.5, 0.63], [0.7, 0.83], [0.9, 0.99]];
  ctx.lineWidth = 7;
  for (const [f0, f1] of zones) {
    const i0 = Math.floor(f0 * TRACK.count);
    const i1 = Math.floor(f1 * TRACK.count);
    for (let i = i0; i < i1; i += 2) {
      const a = pointAt(i);
      const b = pointAt(i + 1);
      const t = tangentAt(i);
      for (const side of [-1, 1]) {
        const ox = -t[1] * HALF_WIDTH * side;
        const oy = t[0] * HALF_WIDTH * side;
        ctx.strokeStyle = (Math.floor(i / 2) % 2 === 0) ? '#e5e7eb' : '#dc2626';
        ctx.beginPath();
        ctx.moveTo(a[0] + ox, a[1] + oy);
        ctx.lineTo(b[0] + ox, b[1] + oy);
        ctx.stroke();
      }
    }
  }
}

export function drawTrack(ctx, cam) {
  const { pts, count } = TRACK;
  // Grass base.
  ctx.fillStyle = '#3f7d3c';
  ctx.fillRect(cam.x, cam.y, cam.w, cam.h);
  // Mown stripes on the grass (cheap, static).
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = Math.floor(cam.y / 140) * 140; y < cam.y + cam.h; y += 280) {
    ctx.fillRect(cam.x, y, cam.w, 140);
  }
  // Sea strip on the east edge with a sand beach.
  ctx.fillStyle = '#2b6cb0';
  ctx.fillRect(WORLD.w - 170, cam.y, 170, cam.h);
  ctx.fillStyle = '#e7d8a8';
  ctx.fillRect(WORLD.w - 190, cam.y, 20, cam.h);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 2;
  for (let y = Math.floor(cam.y / 90) * 90; y < cam.y + cam.h; y += 90) {
    ctx.beginPath();
    ctx.moveTo(WORLD.w - 170, y + 20);
    ctx.quadraticCurveTo(WORLD.w - 140, y + 35, WORLD.w - 110, y + 18);
    ctx.stroke();
  }
  // Gravel traps outside the hairpin and the final corner.
  ctx.fillStyle = '#b8a88f';
  for (const f of [0.56, 0.95]) {
    const idx = indexAt(f * TRACK.length);
    const [px, py] = pointAt(idx);
    const [tx, ty] = tangentAt(idx);
    ctx.beginPath();
    ctx.ellipse(px - ty * (HALF_WIDTH + 45), py + tx * (HALF_WIDTH + 45), 70, 46, Math.atan2(ty, tx), 0, Math.PI * 2);
    ctx.fill();
  }
  // Tarmac: one wide stroke along the centreline, then a darker inner stroke.
  const path = () => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < count; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
  };
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#33363b';
  ctx.lineWidth = TRACK_WIDTH;
  path();
  ctx.stroke();
  ctx.strokeStyle = '#3d4046';
  ctx.lineWidth = TRACK_WIDTH - 14;
  path();
  ctx.stroke();
  // Centre dashed line.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([26, 30]);
  path();
  ctx.stroke();
  ctx.setLineDash([]);
  drawKerbs(ctx, cam);
  // Start/finish checker band across the tarmac at s = 0.
  const [sx, sy] = pointAt(0);
  const [stx, sty] = tangentAt(0);
  const nx = -sty;
  const ny = stx;
  const sq = 11;
  for (let r = -4; r < 4; r++) {
    for (let c = 0; c < 2; c++) {
      ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
      const cx = sx + nx * r * sq + stx * (c * sq - sq);
      const cy = sy + ny * r * sq + sty * (c * sq - sq);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.atan2(sty, stx));
      ctx.fillRect(-sq / 2, -sq / 2, sq, sq);
      ctx.restore();
    }
  }
  // Boost pads: cyan chevrons on the straight.
  for (const p of PADS) {
    for (let s = p.s0 + 8; s < p.s1; s += 26) {
      const idx = indexAt(s);
      const [px, py] = pointAt(idx);
      const [tx, ty] = tangentAt(idx);
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(Math.atan2(ty, tx));
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.lineTo(-10, -16);
      ctx.lineTo(-2, 0);
      ctx.lineTo(-10, 16);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }
  // Grandstands.
  for (const st of DECOR.stands) {
    ctx.save();
    ctx.translate(st.x, st.y);
    ctx.rotate(st.angle);
    ctx.fillStyle = '#475569';
    ctx.fillRect(-52, -16, 104, 32);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(-52, -16, 104, 10);
    ctx.fillStyle = '#f8fafc';
    for (let k = 0; k < 9; k++) ctx.fillRect(-46 + k * 11, -4, 5, 5);
    ctx.restore();
  }
  // Floodlight poles.
  for (const l of DECOR.lights) {
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(l.x, l.y - 26);
    ctx.stroke();
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(l.x, l.y - 28, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  // Palm trees: shadow, trunk, fronds.
  for (const p of DECOR.palms) {
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(p.x + 5, p.y + 7, 13 * p.r, 8 * p.r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7c5a3a';
    ctx.lineWidth = 4 * p.r;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
    ctx.lineTo(p.x + p.lean * 10, p.y - 14 * p.r);
    ctx.stroke();
    ctx.fillStyle = '#2f9e44';
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + p.lean;
      ctx.beginPath();
      ctx.ellipse(p.x + p.lean * 10 + Math.cos(a) * 9 * p.r, p.y - 14 * p.r + Math.sin(a) * 6 * p.r, 10 * p.r, 4 * p.r, a, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}
