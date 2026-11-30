// EMBERFALL — deterministic shot staging. ?shot=<name>&seed=1 builds the
// scene, advances a fixed number of frames so particles/flames settle,
// then signals SHOT-READY via document.title. Same seed => same pixels.
import { stageShot } from './world.js';

export const SHOT_NAMES = ['day-gather', 'night-wolves', 'build-craft', 'overview'];

export function cameraFor(shotName, s) {
  const p = s.player;
  // Frame the action: player slightly right of centre on gather/build so
  // the target tree / wall reads; centre on night/overview.
  let cx = p.x - 640, cy = p.y - 240;
  if (shotName === 'day-gather') { cx = 640 - 560; cy = 420 - 260; }
  if (shotName === 'night-wolves') { cx = 800 - 640; cy = 510 - 240; }
  if (shotName === 'build-craft') { cx = 790 - 600; cy = 480 - 250; }
  if (shotName === 'overview') { cx = 800 - 640; cy = 500 - 240; }
  cx = Math.max(0, Math.min(cx, 1600 - 1280));
  cy = Math.max(0, Math.min(cy, 1000 - 480));
  return { x: cx, y: cy };
}

export function prepareShot(shotName, seed) {
  const s = stageShot(shotName, seed);
  if (shotName === 'overview') s.showStats = true;
  return s;
}
