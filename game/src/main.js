// EMBERFALL — game loop + glue. Live play: WASD + mouse. Staged shots:
// ?shot=day-gather|night-wolves|build-craft|overview&seed=1 renders one
// deterministic frame and sets document.title = 'SHOT-READY'.
import { CONFIG } from './config.js';
import { newGame, step, gather, eatBerry, startBuild } from './world.js';
import { drawWorld, drawHUD } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { cameraFor, prepareShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = parseInt(params.get('seed') || '1', 10) || 1;

let state;
let camera = { x: 0, y: 0 };
let staged = false;

if (shotName) {
  state = prepareShot(shotName, seed);
  camera = cameraFor(shotName, state);
  state.time = 3.7; // flames + sway mid-cycle, identical every retake
  // Advance the world a fixed 12 steps so particles from staging settle.
  for (let i = 0; i < 12; i++) step(state, {}, 1 / 60);
  state.time = 3.7;
} else {
  state = newGame(seed);
  state.time = 0;
}

const input = createInput(canvas);
const audio = createAudio();
const statusEl = document.getElementById('status');

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

function liveCamera() {
  const p = state.player;
  camera.x = Math.max(0, Math.min(p.x - canvas.width / 2, CONFIG.WORLD_W - canvas.width));
  camera.y = Math.max(0, Math.min(p.y - canvas.height / 2, CONFIG.WORLD_H - canvas.height));
  if (canvas.width >= CONFIG.WORLD_W) camera.x = 0;
  if (canvas.height >= CONFIG.WORLD_H) camera.y = 0;
}

let last = performance.now();
let shotReadyAt = 0;

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (shotName) {
    // Staged frame: draw once, then signal readiness.
    ctx.save();
    if (state.shake > 0) ctx.translate((Math.random() - 0.5) * 6, (Math.random() - 0.5) * 6);
    drawWorld(ctx, state, camera, canvas.width, canvas.height);
    ctx.restore();
    drawHUD(ctx, state, canvas.width, canvas.height);
    if (!staged) {
      staged = true;
      shotReadyAt = now;
      document.title = 'SHOT-READY';
    }
    return;
  }
  // ---- live play ----
  audio.unlock();
  if (input.restart && state.gameOver) { state = newGame(seed); input.restart = false; }
  if (input.digit) {
    const tool = CONFIG.TOOLS[parseInt(input.digit, 10) - 1];
    if (tool) state.player.tool = tool.id;
    input.digit = null;
  }
  if (input.eat) { if (eatBerry(state)) audio.eat(); input.eat = false; }
  if (input.click) {
    audio.unlock();
    gather(state);
    if (state.player.swingTarget) audio.chop();
    input.click = null;
  }
  if (input.build && !state.buildMode) {
    if (startBuild(state, 'campfire')) audio.build();
  }
  const stepInput = { up: input.up, down: input.down, left: input.left, right: input.right, build: input.build };
  step(state, stepInput, dt);
  liveCamera();
  ctx.save();
  if (state.shake > 0) ctx.translate((Math.random() - 0.5) * state.shake * 24, (Math.random() - 0.5) * state.shake * 24);
  drawWorld(ctx, state, camera, canvas.width, canvas.height);
  ctx.restore();
  drawHUD(ctx, state, canvas.width, canvas.height);
  const p = state.player;
  statusEl.textContent = `Day ${state.day}. Health ${Math.round(p.hp)}. Hunger ${Math.round(p.hunger)}. Wood ${p.inv.wood}, stone ${p.inv.stone}, berries ${p.inv.berries}.`;
  requestAnimationFrame(frame);
}

if (shotName) {
  // One deterministic paint, then the title signal shot.mjs waits for.
  requestAnimationFrame(frame);
} else {
  requestAnimationFrame(frame);
}
