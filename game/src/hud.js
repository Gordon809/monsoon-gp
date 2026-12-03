// Monsoon GP — HUD. DOM overlay on top of the canvas: lap, position, speed,
// timer, best lap, start lights, messages, minimap, menu / results panels.
// Kept off the road: everything sits at the screen edges.

import { LAPS } from './config.js';
import { TRACK, pointAt } from './track.js';
import { fmtTime, PHASE } from './race.js';

export function buildHud() {
  const root = document.getElementById('hud');
  root.innerHTML = `
    <div id="hud-top">
      <div class="hud-box" id="hud-lap">LAP 1/${LAPS}</div>
      <div class="hud-box" id="hud-pos">8/8</div>
      <div class="hud-box" id="hud-time">0:00.000</div>
    </div>
    <div id="hud-speed"><span id="hud-speed-num">0</span><span class="unit">km/h</span></div>
    <div id="hud-best">BEST --:--.---</div>
    <div id="hud-lights"></div>
    <div id="hud-msg"></div>
    <canvas id="minimap" width="220" height="150"></canvas>
    <div id="hud-panel"></div>
  `;
  return {
    lap: document.getElementById('hud-lap'),
    pos: document.getElementById('hud-pos'),
    time: document.getElementById('hud-time'),
    speed: document.getElementById('hud-speed-num'),
    best: document.getElementById('hud-best'),
    lights: document.getElementById('hud-lights'),
    msg: document.getElementById('hud-msg'),
    minimap: document.getElementById('minimap'),
    panel: document.getElementById('hud-panel'),
  };
}

let msgTimer = 0;
export function showMessage(hud, text, seconds = 2.5) {
  hud.msg.textContent = text;
  hud.msg.style.opacity = '1';
  msgTimer = seconds;
}

export function updateHud(hud, race, player, cars, dt) {
  if (msgTimer > 0) {
    msgTimer -= dt;
    if (msgTimer <= 0) hud.msg.style.opacity = '0';
  }
  // When the race is finished, the results table is the source of truth:
  // show the player's final position, not the last live rank (the staged
  // results screen sets results without re-running the live ranking).
  const finalPos = race.phase === PHASE.FINISHED && race.results
    ? race.results.find((r) => r.player)?.position
    : null;
  const shownPos = finalPos ?? player.position;
  hud.lap.textContent = `LAP ${Math.min(player.lap, LAPS)}/${LAPS}`;
  hud.pos.textContent = `${shownPos}/8`;
  hud.time.textContent = fmtTime(race.raceT);
  // px/s -> km/h feel, capped at 320: a race car never reads 461 km/h.
  hud.speed.textContent = String(Math.min(320, Math.round(Math.abs(player.speed) * 0.72)));
  hud.best.textContent = `BEST ${fmtTime(player.bestLap)}`;
  // Position colour: green when leading, amber mid-pack, red at the back.
  hud.pos.style.background = shownPos <= 2 ? '#16a34a' : shownPos <= 5 ? '#d97706' : '#dc2626';
  // Start lights.
  if (race.phase === PHASE.COUNTDOWN) {
    let html = '';
    for (let i = 0; i < 3; i++) html += `<div class="light ${i < race.lights ? 'on' : ''}"></div>`;
    hud.lights.innerHTML = html;
  } else if (race.phase === PHASE.RACING && race.raceT < 1.2) {
    hud.lights.innerHTML = '<div class="go">GO!</div>';
  } else {
    hud.lights.innerHTML = '';
  }
  // Final lap / finish callouts.
  if (race.phase === PHASE.RACING && player.lap === LAPS && player.nextCp === 1 && player.lapTimes.length === LAPS - 1) {
    showMessage(hud, 'FINAL LAP', 0.5);
  }
  drawMinimap(hud.minimap, cars);
}

function drawMinimap(canvas, cars) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width;
  const H = canvas.height;
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(2,6,23,0.72)';
  ctx.beginPath();
  ctx.roundRect(0, 0, W, H, 10);
  ctx.fill();
  const sx = (W - 16) / 2400;
  const sy = (H - 16) / 1600;
  const s = Math.min(sx, sy);
  const ox = (W - 2400 * s) / 2;
  const oy = (H - 1600 * s) / 2;
  // Track outline.
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 5;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  TRACK.pts.forEach(([x, y], i) => {
    const px = ox + x * s;
    const py = oy + y * s;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  // Start line tick.
  const [sx0, sy0] = pointAt(0);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(ox + sx0 * s - 3, oy + sy0 * s - 3, 6, 6);
  // Cars.
  for (const c of cars) {
    ctx.fillStyle = c.color;
    ctx.beginPath();
    ctx.arc(ox + c.x * s, oy + c.y * s, c.player ? 5 : 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (c.player) {
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
  }
}

export function showMenu(hud, onStart, onHelp) {
  hud.panel.innerHTML = `
    <div class="panel">
      <h1>MONSOON GP</h1>
      <p class="sub">Lingkar Pesisir &middot; 3 laps &middot; 8 cars &middot; light rain</p>
      <p class="keys">↑ / W accelerate &nbsp;·&nbsp; ↓ / S brake &nbsp;·&nbsp; ← → steer<br>
      SPACE drift &nbsp;·&nbsp; R restart &nbsp;·&nbsp; P pause &nbsp;·&nbsp; M mute &nbsp;·&nbsp; H help</p>
      <button id="btn-start">START RACE</button>
      <button id="btn-help" class="ghost">HOW TO PLAY</button>
      <p class="tip">Cyan chevrons on the straight are boost pads. Kerbs slow you down — brake early for the hairpin.</p>
    </div>`;
  hud.panel.style.display = 'flex';
  document.getElementById('btn-start').addEventListener('click', onStart);
  document.getElementById('btn-help').addEventListener('click', onHelp);
}

export function showHelp(hud, onBack) {
  hud.panel.innerHTML = `
    <div class="panel">
      <h1>HOW TO PLAY</h1>
      <p class="keys" style="text-align:left">
      • 3 laps around Lingkar Pesisir. Pass every checkpoint in order — cutting the track never counts.<br>
      • The field is 8 cars. Your car is the teal <b>Kancil GT</b> with the yellow stripe.<br>
      • Boost pads (cyan chevrons) on the main straight give you a speed burst.<br>
      • Hold SPACE to drift through corners: you keep speed but slide wide, so aim early.<br>
      • Grass and gravel slow you down a lot. Rain makes the off-line grip worse.<br>
      • R restarts the race, P pauses, M mutes the engine sound.</p>
      <button id="btn-back">BACK</button>
    </div>`;
  hud.panel.style.display = 'flex';
  document.getElementById('btn-back').addEventListener('click', onBack);
}

export function showResults(hud, race, onRestart) {
  const rows = race.results.map((r) => `
    <tr class="${r.player ? 'me' : ''}">
      <td>${r.position}</td>
      <td style="color:${r.color}">●</td>
      <td>${r.name}</td>
      <td>${r.finished ? fmtTime(r.totalTime) : 'DNF'}</td>
      <td>${fmtTime(r.bestLap)}</td>
    </tr>`).join('');
  const me = race.results.find((r) => r.player);
  hud.panel.innerHTML = `
    <div class="panel">
      <h1>${me.position === 1 ? '🏆 YOU WIN!' : `FINISH — P${me.position}`}</h1>
      <p class="sub">Total ${fmtTime(me.totalTime)} &middot; Best lap ${fmtTime(me.bestLap)}</p>
      <table>${rows}</table>
      <button id="btn-again">RACE AGAIN</button>
    </div>`;
  hud.panel.style.display = 'flex';
  document.getElementById('btn-again').addEventListener('click', onRestart);
}

export function hidePanel(hud) {
  hud.panel.style.display = 'none';
  hud.panel.innerHTML = '';
}
