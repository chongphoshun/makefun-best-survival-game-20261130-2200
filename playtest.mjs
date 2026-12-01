// EMBERFALL — headless playtest (Node, no browser). Imports the DOM-free
// simulation and asserts the systems that must work: deterministic staging,
// gathering pays out, rabbit hunting pays meat, crafting consumes + builds,
// wolves close in at night, hunger drains and berries/meat restore it,
// 600 steps run clean.
//   node playtest.mjs
import { newGame, step, gather, eatBerry, eatMeat, eatFood, startBuild, stageShot, snapshot } from './game/src/world.js';
import { CONFIG, timeLabel, isNight } from './game/src/config.js';
import { cameraFor, prepareShot } from './game/src/shots.js';

let pass = 0, fail = 0;
function check(name, cond, detail = '') {
  if (cond) { pass++; console.log(`PASS ${name}${detail ? ` — ${detail}` : ''}`); }
  else { fail++; console.log(`FAIL ${name}${detail ? ` — ${detail}` : ''}`); }
}
const idle = {};

// 1. Deterministic staging: same shot twice => same snapshot.
const a = stageShot('dusk'); const b = stageShot('dusk');
check('staging deterministic (dusk)', snapshot(a) === snapshot(b), snapshot(a));
const c = stageShot('night-wolves'); const d = stageShot('night-wolves');
check('staging deterministic (night-wolves)', snapshot(c) === snapshot(d));
check('night shot has exactly 2 wolves', c.wolves.length === 2, `${c.wolves.length} wolves`);
check('night shot HP/Hunger staged', c.player.hp === 74 && c.player.hunger === 62, `HP ${c.player.hp} Hunger ${c.player.hunger}`);
check('dusk is twilight, not night', timeLabel(0.60) === 'DUSK' && !isNight(0.60), `label ${timeLabel(0.60)}, night=${isNight(0.60)}`);
check('dusk shot: 1 wolf at the treeline + a rabbit in sight', (() => { const s = stageShot('dusk'); return s.wolves.length === 1 && s.rabbits.length === 5 && s.rabbits.some((r) => Math.hypot(r.x - s.player.x, r.y - s.player.y) < 150); })());
check('build shot wall 62% built', (() => { const s = stageShot('build-craft'); return s.buildMode === 'wall' && Math.abs(s.buildProgress - 0.62) < 0.001; })());
check('dawn-victory shot Day 4 won + stats', (() => { const s = stageShot('dawn-victory'); return s.day === 4 && s.won && s.stats.wolvesRepelled === 7 && s.stats.rabbitsCaught === 2 && s.walls.length === 6 && s.fires.length === 2; })());
check('staged shots prune edge fragments', (() => {
  for (const name of ['dusk', 'night-wolves', 'build-craft', 'dawn-victory']) {
    const s = prepareShot(name, 1); const cam = cameraFor(name, s);
    if (!s.trees.every((t) => (t.y - cam.y) <= 440)) return false;
    if (!s.rabbits.every((r) => { const sy = r.y - cam.y, sx = r.x - cam.x; return sy >= 80 && sy <= 455 && sx >= 15 && sx <= 1265; })) return false;
  }
  return true;
})());

// 2. Gathering: stand next to a tree, chop 3x => wood +4.
{
  const s = newGame(1);
  const t = s.trees.find((x) => x.hp > 0);
  s.player.x = t.x - 30; s.player.y = t.y;
  const before = s.player.inv.wood;
  for (let i = 0; i < 3; i++) { gather(s); s.player.swing = 0; }
  check('chop tree 3x pays +4 wood', s.player.inv.wood === before + CONFIG.WOOD_PER_TREE, `wood ${before} -> ${s.player.inv.wood}`);
  check('felled tree counted', s.stats.treesFelled === 1);
}
// 3. Mining + berries.
{
  const s = newGame(1);
  const r = s.rocks.find((x) => x.hp > 0);
  s.player.x = r.x - 30; s.player.y = r.y;
  for (let i = 0; i < 3; i++) { gather(s); s.player.swing = 0; }
  check('mine rock 3x pays +3 stone', s.player.inv.stone === CONFIG.STONE_PER_ROCK, `stone ${s.player.inv.stone}`);
  const bush = s.bushes.find((x) => x.berries > 0);
  s.player.x = bush.x - 30; s.player.y = bush.y;
  gather(s);
  check('pick bush pays +3 berries', s.player.inv.berries === CONFIG.BERRIES_PER_BUSH, `berries ${s.player.inv.berries}`);
}
// 4. Crafting: campfire costs 5 wood + 3 stone, builds after holding F.
{
  const s = newGame(1);
  s.player.inv.wood = 10; s.player.inv.stone = 5;
  check('can afford campfire', startBuild(s, 'campfire') === true);
  const firesBefore = s.fires.length;
  for (let i = 0; i < 200; i++) step(s, { build: true }, 1 / 60);
  check('campfire finishes + costs paid', s.fires.length === firesBefore + 1 && s.player.inv.wood === 5 && s.player.inv.stone === 2,
    `fires ${firesBefore}->${s.fires.length}, wood ${s.player.inv.wood}, stone ${s.player.inv.stone}`);
  const s2 = newGame(1);
  check('cannot afford campfire with empty hands', startBuild(s2, 'campfire') === false);
}
// 5. Wolves close in at night and bite — away from any campfire, so the
// fire's repel effect does not mask the hunt. (Near a fire they correctly
// burn and flee; that is tested separately in the fire-heal check.)
{
  const s = newGame(1);
  s.fires = []; // no fire: pure hunt
  s.dayFrac = 0.8;
  s.player.x = 800; s.player.y = 500;
  s.wolves = [{ id: 0, name: 'Grey Wolf', x: 1100, y: 500, hp: 30, attackCd: 0, state: 'hunt', burn: 0 }];
  const d0 = Math.hypot(s.wolves[0].x - s.player.x, s.wolves[0].y - s.player.y);
  for (let i = 0; i < 120; i++) step(s, idle, 1 / 60);
  const d1 = Math.hypot(s.wolves[0].x - s.player.x, s.wolves[0].y - s.player.y);
  check('wolf closes in at night', d1 < d0, `dist ${Math.round(d0)} -> ${Math.round(d1)}`);
  const hp0 = s.player.hp;
  for (let i = 0; i < 120; i++) step(s, idle, 1 / 60);
  check('wolf bite damages player', s.player.hp < hp0, `HP ${hp0} -> ${Math.round(s.player.hp)}`);
  // And near a fire, the same wolf burns and flees instead of biting.
  const s2 = newGame(1); // starter fire at (800,470) stays lit
  s2.dayFrac = 0.8;
  s2.player.x = 800; s2.player.y = 500;
  s2.wolves = [{ id: 0, name: 'Grey Wolf', x: 820, y: 500, hp: 30, attackCd: 0, state: 'hunt', burn: 0 }];
  const hp2 = s2.player.hp;
  for (let i = 0; i < 180; i++) step(s2, idle, 1 / 60);
  check('campfire repels wolf (no bite at the fire)', s2.player.hp === hp2 && (s2.wolves.length === 0 || s2.wolves[0].state === 'flee'),
    `HP ${hp2} -> ${Math.round(s2.player.hp)}, wolves left ${s2.wolves.length}`);
}
// 6. Hunger drains; a berry restores 16.
{
  const s = newGame(1);
  const h0 = s.player.hunger;
  for (let i = 0; i < 600; i++) step(s, idle, 1 / 60);
  check('hunger drains over 10 s', s.player.hunger < h0, `${h0} -> ${s.player.hunger.toFixed(1)}`);
  s.player.inv.berries = 2;
  eatBerry(s);
  check('berry restores hunger', s.player.hunger > 90, `hunger ${s.player.hunger.toFixed(1)}`);
  const s2 = newGame(1);
  check('eat with no berries fails', eatBerry(s2) === false);
}
// 7. 600 steps run clean, day advances, no crash.
{
  const s = newGame(1);
  const t0 = Date.now();
  for (let i = 0; i < 600; i++) step(s, { right: i < 100, up: i >= 100 && i < 200 }, 1 / 60);
  const ms = Date.now() - t0;
  check('600 steps run clean', !s.gameOver && s.time > 9, `10 s simulated in ${ms} ms, dayFrac ${s.dayFrac.toFixed(3)}`);
  check('player moved', s.player.x !== 800 || s.player.y !== 500, `at (${Math.round(s.player.x)}, ${Math.round(s.player.y)})`);
}
// 8. Fire heals the player standing near it.
{
  const s = newGame(1);
  s.player.hp = 50; s.player.x = 800; s.player.y = 500; // on the starter fire
  for (let i = 0; i < 300; i++) step(s, idle, 1 / 60);
  check('campfire heals nearby player', s.player.hp > 50, `HP 50 -> ${s.player.hp.toFixed(1)}`);
}
// 9. Rabbit hunting: spawn in PINEWOOD, flee, axe catch pays meat, meat feeds.
{
  const s = newGame(1);
  check('rabbits spawn in PINEWOOD by day', s.rabbits.length === 5, `${s.rabbits.length} rabbits`);
  // Flee: walk up to one, it hops away.
  const r0 = s.rabbits[0];
  s.player.x = r0.x - 50; s.player.y = r0.y;
  const d0 = Math.hypot(r0.x - s.player.x, r0.y - s.player.y);
  for (let i = 0; i < 60; i++) step(s, idle, 1 / 60);
  const d1 = Math.hypot(r0.x - s.player.x, r0.y - s.player.y);
  check('rabbit flees when approached', d1 > d0, `dist ${Math.round(d0)} -> ${Math.round(d1)}`);
}
{
  // Catch: isolated rabbit, nothing else in reach.
  const s = newGame(1);
  s.trees = []; s.rocks = []; s.bushes = [];
  const r = s.rabbits[0];
  s.player.x = r.x - 30; s.player.y = r.y;
  s.player.tool = 'torch'; // wrong tool: no catch
  gather(s);
  check('no catch without the Stone Axe', s.player.inv.meat === 0 && s.rabbits.length === 5, `meat ${s.player.inv.meat}, rabbits ${s.rabbits.length}`);
  s.player.tool = 'axe'; s.player.swing = 0;
  gather(s);
  check('axe catch pays +1 meat', s.player.inv.meat === 1 && s.stats.rabbitsCaught === 1 && s.rabbits.length === 4,
    `meat ${s.player.inv.meat}, caught ${s.stats.rabbitsCaught}, rabbits ${s.rabbits.length}`);
  // Meat feeds: +40 hunger, more than twice a berry.
  s.player.hunger = 50;
  eatMeat(s);
  check('meat restores 40 hunger', Math.round(s.player.hunger) === 90 && s.player.inv.meat === 0, `hunger ${s.player.hunger.toFixed(1)}`);
  // E eats berries first, then meat.
  s.player.inv.berries = 1; s.player.inv.meat = 1; s.player.hunger = 40;
  eatFood(s);
  check('E eats berry before meat', s.player.inv.berries === 0 && s.player.inv.meat === 1 && Math.round(s.player.hunger) === 56, `berries ${s.player.inv.berries}, meat ${s.player.inv.meat}, hunger ${Math.round(s.player.hunger)}`);
  eatFood(s);
  check('E eats meat when no berries', s.player.inv.meat === 0 && Math.round(s.player.hunger) === 96, `meat ${s.player.inv.meat}, hunger ${Math.round(s.player.hunger)}`);
  // A new rabbit wanders in ~20 s after a catch.
  for (let i = 0; i < 1300; i++) step(s, idle, 1 / 60);
  check('rabbit respawns after ~20 s', s.rabbits.length === 5, `${s.rabbits.length} rabbits`);
}

console.log(`\nplaytest: ${pass} passed, ${fail} failed`);
if (fail > 0) process.exitCode = 1;
