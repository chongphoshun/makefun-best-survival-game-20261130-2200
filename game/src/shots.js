// EMBERFALL — deterministic shot staging. ?shot=<name>&seed=1 builds the
// scene, advances a fixed number of frames so particles/flames settle,
// then signals SHOT-READY via document.title. Same seed => same pixels.
import { stageShot } from './world.js';

export const SHOT_NAMES = ['dusk', 'night-wolves', 'build-craft', 'dawn-victory'];

export function cameraFor(shotName, s) {
  const p = s.player;
  // Frame the action: centre on dusk/night/victory; on build, shift so
  // the wall being raised reads.
  let cx = p.x - 640, cy = p.y - 240;
  if (shotName === 'dusk') { cx = 800 - 640; cy = 510 - 240; }
  if (shotName === 'night-wolves') { cx = 800 - 640; cy = 510 - 240; }
  if (shotName === 'build-craft') { cx = 790 - 600; cy = 480 - 250; }
  if (shotName === 'dawn-victory') { cx = 800 - 640; cy = 500 - 240; }
  cx = Math.max(0, Math.min(cx, 1600 - 1280));
  cy = Math.max(0, Math.min(cy, 1000 - 480));
  return { x: cx, y: cy };
}

// A tree whose trunk stands just outside the frame but whose canopy pokes
// in reads as a dark fragment clipped at the edge (v1 shots 1/4) — and a
// tree whose base sits behind the bottom HUD bar (y 458–480) reads the same
// way, canopy floating with its trunk hidden. Prune those, plus bushes,
// rocks and rabbits that would sit half-hidden behind a HUD bar or past an
// edge. Staging only; live play is untouched.
export function pruneEdgeEntities(s, cam, W = 1280, H = 480) {
  s.trees = s.trees.filter((t) => {
    const sx = t.x - cam.x, sy = t.y - cam.y;
    const canopy = 52 * t.size + 8;
    if (sy > H - 40) return false; // base behind the bottom HUD bar
    const pokesFromBottom = sy > H && sy <= H + canopy && sx > -50 && sx < W + 50;
    const pokesFromRight = sx > W && sx <= W + canopy && sy > -canopy && sy < H + 10;
    return !pokesFromBottom && !pokesFromRight;
  });
  s.bushes = s.bushes.filter((b) => { const sy = b.y - cam.y; return sy <= H - 25; });
  s.rocks = s.rocks.filter((r) => { const sy = r.y - cam.y; return sy <= H - 15; });
  s.rabbits = s.rabbits.filter((r) => {
    const sx = r.x - cam.x, sy = r.y - cam.y;
    return sy >= 80 && sy <= H - 25 && sx >= 15 && sx <= W - 15; // label must clear the top HUD bar
  });
}

export function prepareShot(shotName, seed) {
  const s = stageShot(shotName, seed);
  if (shotName === 'dawn-victory') s.showStats = true;
  pruneEdgeEntities(s, cameraFor(shotName, s));
  return s;
}
