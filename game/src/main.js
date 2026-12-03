// Monsoon GP — game loop, camera, rendering and wiring. Everything else is
// a module with one job; this file only connects them.

import { DRIVERS, WORLD } from './config.js';
import { TRACK, drawTrack } from './track.js';
import { Input } from './input.js';
import { makeCar, placeOnGrid, drawCar } from './car.js';
import { stepCar } from './physics.js';
import { makeAi, aiInput } from './ai.js';
import { makeRace, startCountdown, updateRace, resetRace, PHASE } from './race.js';
import { buildHud, updateHud, showMenu, showHelp, showResults, hidePanel, showMessage } from './hud.js';
import { AudioSys } from './audio.js';
import { makeParticles, updateParticles, drawParticles, drawRain } from './particles.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotMode = parseInt(params.get('shot') || '0', 10);
const autopilot = params.get('autopilot') === '1';

const cars = DRIVERS.map((d, i) => makeCar(d, i));
// The player starts at the back of the grid (slot 7, position 8/8) so the
// race is about fighting through the pack, not defending pole.
let slot = 0;
for (const c of cars) {
  if (c.player) { c.gridSlot = 7; c.position = 8; }
  else { c.gridSlot = slot; c.position = slot + 1; slot++; }
}
const ais = DRIVERS.map((d, i) => makeAi(d, i * 0.618 + 0.13));
const player = cars.find((c) => c.player);
const playerAi = ais[cars.indexOf(player)];
const race = makeRace();
const particles = makeParticles();
const hud = buildHud();
const game = { cars, race, particles, player, hud };

let time = 0;
let paused = false;
let prevPhase = PHASE.MENU;
let prevLights = 0;
let prevCp = 1;
let helpOpen = false;

resetRace(race, cars, placeOnGrid);
Input.init();

function startRace() {
  AudioSys.ensure();
  AudioSys.resume();
  resetRace(race, cars, placeOnGrid);
  prevCp = 1;
  startCountdown(race);
  hidePanel(hud);
  helpOpen = false;
}

function openMenu() {
  resetRace(race, cars, placeOnGrid);
  showMenu(hud, startRace, () => {
    helpOpen = true;
    showHelp(hud, () => { helpOpen = false; openMenu(); });
  });
}

if (shotMode >= 1 && shotMode <= 4) {
  stageShot(game, shotMode);
  hidePanel(hud);
  if (shotMode === 4) showResults(hud, race, () => {});
} else if (autopilot) {
  startRace();
} else {
  openMenu();
}

// Exposed for the play-test: state assertions without touching the DOM.
window.__game = { race, cars, player, startRace, PHASE };

const cam = { x: 0, y: 0, w: 1280, h: 720 };

function updateCamera() {
  cam.x = Math.max(0, Math.min(WORLD.w - cam.w, player.x - cam.w / 2));
  cam.y = Math.max(0, Math.min(WORLD.h - cam.h, player.y - cam.h / 2));
}

function keyboardInput() {
  return {
    throttle: Input.up ? 1 : 0,
    brake: Input.brake ? 1 : 0,
    steer: (Input.left ? -1 : 0) + (Input.right ? 1 : 0),
    drift: Input.drift,
  };
}

function handleKeys() {
  if (Input.was('r') || Input.was('R')) {
    if (!shotMode) startRace();
  }
  if (Input.was('p') || Input.was('P')) {
    paused = !paused;
    showMessage(hud, paused ? 'PAUSED — press P to resume' : 'GO!', 1);
  }
  if (Input.was('m') || Input.was('M')) {
    const muted = AudioSys.toggleMute();
    showMessage(hud, muted ? 'SOUND OFF' : 'SOUND ON', 1);
  }
  if (Input.was('h') || Input.was('H')) {
    if (race.phase === PHASE.MENU && !helpOpen) {
      helpOpen = true;
      showHelp(hud, () => { helpOpen = false; openMenu(); });
    }
  }
  if (Input.was('Enter') && race.phase === PHASE.MENU && !shotMode) startRace();
}

function step(dt) {
  if (race.phase === PHASE.COUNTDOWN || race.phase === PHASE.RACING || race.phase === PHASE.FINISHED) {
    const racing = race.phase === PHASE.RACING;
    // Player: keyboard, or the AI line when autopilot is on for testing.
    const pInput = racing
      ? autopilot
        ? aiInput(player, playerAi, dt, time, player.progress)
        : keyboardInput()
      : { throttle: 0, brake: 0, steer: 0, drift: false };
    stepCar(player, pInput, dt, cars);
    cars.forEach((c, i) => {
      if (c.player) return;
      const input = racing ? aiInput(c, ais[i], dt, time, player.progress) : { throttle: 0, brake: 0, steer: 0, drift: false };
      stepCar(c, input, dt, cars);
    });
    updateRace(race, cars, dt);
    // Countdown beeps on each new light; GO beeps high.
    if (race.phase === PHASE.COUNTDOWN && race.lights !== prevLights) {
      prevLights = race.lights;
      AudioSys.countdownBeep(race.lights);
    }
    if (race.phase === PHASE.RACING && prevLights !== 0) prevLights = 0;
    // Checkpoint chime when the player passes one.
    if (player.nextCp !== prevCp) {
      prevCp = player.nextCp;
      if (race.phase === PHASE.RACING) AudioSys.chime();
    }
    if (race.phase === PHASE.FINISHED && prevPhase !== PHASE.FINISHED) {
      AudioSys.fanfare();
      showResults(hud, race, startRace);
    }
  }
  prevPhase = race.phase;
  updateParticles(particles, cars, dt, true);
  AudioSys.update(player.speed, player.drifting, race.phase === PHASE.RACING);
}

function render() {
  updateCamera();
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0, 0, cam.w, cam.h);
  ctx.save();
  ctx.translate(-cam.x, -cam.y);
  drawTrack(ctx, cam);
  drawParticles(ctx, particles);
  // Draw the back markers first so the leader reads on top.
  const ordered = [...cars].sort((a, b) => b.position - a.position);
  for (const c of ordered) drawCar(ctx, c);
  ctx.restore();
  drawRain(ctx, particles, cam.w, cam.h);
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  time += dt;
  handleKeys();
  if (!paused && !shotMode) step(dt);
  else if (!paused && shotMode) {
    // Staged scenes do not simulate, but rain and spray keep moving.
    updateParticles(particles, cars, dt, true);
  }
  updateHud(hud, race, player, cars, dt);
  render();
  Input.endFrame();
}
requestAnimationFrame(frame);
