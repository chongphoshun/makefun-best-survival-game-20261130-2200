// EMBERFALL — world + simulation. DOM-free: Node playtest imports this.
// A state is plain data; step(state, input, dt) advances it; stageShot()
// builds the four deterministic screenshot scenes.
import { CONFIG, isNight } from './config.js';
import { mulberry32, range, clamp, dist } from './rng.js';

export function newGame(seed = 1) {
  const rng = mulberry32(seed);
  const s = {
    seed, time: 0, day: 1, dayFrac: 0.22,
    player: {
      name: 'Ash', x: 800, y: 500, vx: 0, vy: 0, face: 1,
      hp: 100, hunger: 100, tool: 'axe', swing: 0, swingTarget: null,
      inv: { wood: 0, stone: 0, berries: 0, meat: 0 },
    },
    trees: [], rocks: [], bushes: [], rabbits: [], wolves: [],
    fires: [], walls: [], particles: [], floaters: [],
    stats: { woodGathered: 0, stoneGathered: 0, berriesPicked: 0, wolvesRepelled: 0, daysSurvived: 0, treesFelled: 0, rabbitsCaught: 0 },
    messages: [],
    buildMode: null, buildProgress: 0, buildTarget: null,
    wolvesSpawnedTonight: 0, rabbitRespawn: 0, gameOver: false, won: false,
    shake: 0, chopFlash: 0,
  };
  // PINEWOOD: dense pines left + top; ASHEN MARSH: sparse dead trees bottom-right.
  for (let i = 0; i < 46; i++) {
    const inPine = i < 30;
    const x = inPine ? range(rng, 60, 760) : range(rng, 900, 1540);
    const y = inPine ? range(rng, 90, 900) : range(rng, 620, 940);
    if (dist(x, y, 800, 500) < 120) continue; // keep the camp clearing open
    s.trees.push({ id: i, kind: inPine ? 'pine' : 'dead', x, y, hp: CONFIG.CHOP_HITS, maxHp: CONFIG.CHOP_HITS, sway: rng() * 6.28, size: range(rng, 0.85, 1.25) });
  }
  for (let i = 0; i < 18; i++) {
    const x = range(rng, 80, 1520), y = range(rng, 90, 920);
    if (dist(x, y, 800, 500) < 110) continue;
    s.rocks.push({ id: i, x, y, hp: CONFIG.MINE_HITS, maxHp: CONFIG.MINE_HITS, size: range(rng, 0.8, 1.3) });
  }
  for (let i = 0; i < 12; i++) {
    const x = range(rng, 100, 1500), y = range(rng, 100, 900);
    if (dist(x, y, 800, 500) < 110) continue;
    s.bushes.push({ id: i, x, y, berries: CONFIG.BERRIES_PER_BUSH, regrow: 0 });
  }
  for (let i = 0; i < 5; i++) {
    s.rabbits.push({ id: i, name: 'Rabbit', x: range(rng, 200, 1400), y: range(rng, 150, 850), vx: 0, vy: 0, flee: 0 });
  }
  // The starter camp: one campfire + stockpile marker at the clearing.
  s.fires.push({ id: 0, x: 800, y: 470, lit: true, fuel: 100 });
  return s;
}

export function addMessage(s, text) {
  s.messages.unshift({ text, t: s.time });
  if (s.messages.length > 4) s.messages.pop();
}

function nearestInRange(s, list, maxD) {
  let best = null, bd = maxD;
  for (const e of list) {
    const d = dist(s.player.x, s.player.y, e.x, e.y);
    if (d < bd) { bd = d; best = e; }
  }
  return best;
}

export function gather(s) {
  const p = s.player;
  if (p.swing > 0) return;
  // Rabbits first — but only with the Stone Axe in hand. A torch or hammer
  // just scares them off; the axe is the hunting tool.
  if (p.tool === 'axe') {
    const rabbit = nearestInRange(s, s.rabbits, CONFIG.GATHER_RANGE);
    if (rabbit) { catchRabbit(s, rabbit); return; }
  }
  // Trees first, then rocks, then bushes — the closest thing in reach.
  const tree = nearestInRange(s, s.trees.filter((t) => t.hp > 0), CONFIG.GATHER_RANGE);
  const rock = nearestInRange(s, s.rocks.filter((r) => r.hp > 0), CONFIG.GATHER_RANGE);
  const bush = nearestInRange(s, s.bushes.filter((b) => b.berries > 0), CONFIG.GATHER_RANGE);
  let target = null, kind = '';
  const dt = tree ? dist(p.x, p.y, tree.x, tree.y) : 1e9;
  const dr = rock ? dist(p.x, p.y, rock.x, rock.y) : 1e9;
  const db = bush ? dist(p.x, p.y, bush.x, bush.y) : 1e9;
  if (dt <= dr && dt <= db && tree) { target = tree; kind = 'tree'; }
  else if (dr <= db && rock) { target = rock; kind = 'rock'; }
  else if (bush) { target = bush; kind = 'bush'; }
  if (!target) { addMessage(s, 'Nothing in reach — walk closer'); return; }
  p.swing = 0.28; p.swingTarget = { kind, id: target.id };
  p.face = target.x >= p.x ? 1 : -1;
  if (kind === 'bush') {
    const n = target.berries;
    target.berries = 0; target.regrow = 45;
    p.inv.berries += n; s.stats.berriesPicked += n;
    burst(s, target.x, target.y - 14, '#e5484d', 8);
    addMessage(s, `Picked ${n} Ember Berries (+${n * CONFIG.BERRY_HUNGER} hunger when eaten)`);
    p.swingTarget = null;
    return;
  }
  target.hp -= 1;
  s.chopFlash = 0.12;
  burst(s, target.x, target.y - 20, kind === 'tree' ? '#8a5a2b' : '#9aa3ad', 6);
  if (target.hp <= 0) {
    if (kind === 'tree') {
      p.inv.wood += CONFIG.WOOD_PER_TREE; s.stats.woodGathered += CONFIG.WOOD_PER_TREE; s.stats.treesFelled += 1;
      burst(s, target.x, target.y - 30, '#3f7d3a', 16);
      addMessage(s, `Felled a pine! +${CONFIG.WOOD_PER_TREE} Wood (total ${p.inv.wood})`);
    } else {
      p.inv.stone += CONFIG.STONE_PER_ROCK; s.stats.stoneGathered += CONFIG.STONE_PER_ROCK;
      burst(s, target.x, target.y - 10, '#b9c2cc', 12);
      addMessage(s, `Mined the boulder! +${CONFIG.STONE_PER_ROCK} Stone (total ${p.inv.stone})`);
    }
  }
}

export function eatBerry(s) {
  const p = s.player;
  if (p.inv.berries <= 0) { addMessage(s, 'No berries — pick a bush first'); return false; }
  p.inv.berries -= 1;
  p.hunger = clamp(p.hunger + CONFIG.BERRY_HUNGER, 0, 100);
  addMessage(s, `Ate an Ember Berry — Hunger ${Math.round(p.hunger)}/100`);
  return true;
}

// Rabbits: quick prey that pays in real food. Catch one with the Stone Axe
// in hand (click while close); it drops Meat worth +40 hunger — more than
// twice a berry. A new rabbit wanders in ~20 s after a catch, so the hunt
// never runs dry.
const rabbitRng = mulberry32(777);
export function spawnRabbit(s) {
  let x = 0, y = 0;
  for (let tries = 0; tries < 8; tries++) {
    x = range(rabbitRng, 200, 1400); y = range(rabbitRng, 150, 850);
    if (dist(x, y, s.player.x, s.player.y) > 200) break;
  }
  s.rabbits.push({ id: (s.rabbits.reduce((m, r) => Math.max(m, r.id), -1)) + 1, name: 'Rabbit', x, y, vx: 0, vy: 0, flee: 0 });
}

export function catchRabbit(s, rabbit) {
  const p = s.player;
  s.rabbits = s.rabbits.filter((r) => r !== rabbit);
  p.inv.meat += 1; s.stats.rabbitsCaught += 1;
  s.rabbitRespawn = CONFIG.RABBIT_RESPAWN_S;
  p.swing = 0.28; p.swingTarget = null;
  p.face = rabbit.x >= p.x ? 1 : -1;
  burst(s, rabbit.x, rabbit.y - 8, '#cfc4b0', 10);
  addMessage(s, `Caught a Rabbit! +1 Meat — eat it (E) for +${CONFIG.MEAT_HUNGER} hunger`);
}

export function eatMeat(s) {
  const p = s.player;
  if (p.inv.meat <= 0) { addMessage(s, 'No meat — catch a rabbit first'); return false; }
  p.inv.meat -= 1;
  p.hunger = clamp(p.hunger + CONFIG.MEAT_HUNGER, 0, 100);
  addMessage(s, `Ate Roast Rabbit — Hunger ${Math.round(p.hunger)}/100`);
  return true;
}

// E eats whatever food is on hand: berries first, then meat.
export function eatFood(s) {
  if (s.player.inv.berries > 0) return eatBerry(s);
  return eatMeat(s);
}

export function canAfford(s, cost) {
  return s.player.inv.wood >= (cost.wood || 0) && s.player.inv.stone >= (cost.stone || 0);
}

export function startBuild(s, kind) {
  const cost = kind === 'campfire' ? CONFIG.COST_CAMPFIRE : CONFIG.COST_WALL;
  if (!canAfford(s, cost)) {
    addMessage(s, `Need ${cost.wood} Wood${cost.stone ? ` + ${cost.stone} Stone` : ''} to build ${kind === 'campfire' ? 'a Campfire' : 'a Wall'}`);
    return false;
  }
  const p = s.player;
  const bx = p.x + p.face * 52, by = p.y + 26;
  s.buildMode = kind;
  s.buildTarget = { x: clamp(bx, 60, CONFIG.WORLD_W - 60), y: clamp(by, 90, CONFIG.WORLD_H - 40) };
  s.buildProgress = 0;
  return true;
}

function finishBuild(s) {
  const kind = s.buildMode, t = s.buildTarget;
  const cost = kind === 'campfire' ? CONFIG.COST_CAMPFIRE : CONFIG.COST_WALL;
  s.player.inv.wood -= cost.wood; s.player.inv.stone -= cost.stone;
  if (kind === 'campfire') {
    s.fires.push({ id: s.fires.length, x: t.x, y: t.y, lit: true, fuel: 100 });
    addMessage(s, 'Campfire built! Its light burns Grey Wolves.');
  } else {
    s.walls.push({ id: s.walls.length, x: t.x, y: t.y, hp: 40 });
    addMessage(s, 'Wooden Wall raised — wolves must go around.');
  }
  s.buildMode = null; s.buildTarget = null; s.buildProgress = 0;
}

export function spawnWolf(s, x, y) {
  const id = s.wolves.length + s.stats.wolvesRepelled;
  s.wolves.push({ id, name: 'Grey Wolf', x, y, hp: CONFIG.WOLF_HP, attackCd: 0, state: 'hunt', burn: 0 });
  s.wolvesSpawnedTonight += 1;
}

// Particles use their own seeded stream, never Math.random — staged shots
// must retake pixel-identical.
const particleRng = mulberry32(20261201);
export function burst(s, x, y, color, n) {
  for (let i = 0; i < n; i++) {
    s.particles.push({ x, y, vx: (particleRng() - 0.5) * 160, vy: -particleRng() * 120 - 20, life: 0.5 + particleRng() * 0.4, color, size: 2 + particleRng() * 3 });
  }
}

export function step(s, input, dt) {
  if (s.gameOver) return;
  s.time += dt;
  const p = s.player;
  // Day clock: dayFrac advances; crossing midnight starts a new day.
  const prevFrac = s.dayFrac;
  s.dayFrac += dt / CONFIG.DAY_LENGTH_S;
  if (s.dayFrac >= 1) {
    s.dayFrac -= 1; s.day += 1; s.stats.daysSurvived = s.day - 1;
    s.wolvesSpawnedTonight = 0;
    addMessage(s, `Day ${s.day} — the night was survived.`);
  }
  const night = isNight(s.dayFrac);
  // Night spawns: up to 2 + day wolves, trickling in after dusk.
  if (night && s.wolvesSpawnedTonight < 1 + s.day) {
    const edge = s.wolvesSpawnedTonight % 2 === 0;
    spawnWolf(s, edge ? p.x - 420 : p.x + 420, p.y + (edge ? -80 : 90));
    addMessage(s, 'A Grey Wolf howls in the dark…');
  }
  // Movement (WASD), clamped to the world.
  const sp = CONFIG.PLAYER_SPEED * (p.swing > 0 ? 0.4 : 1);
  let mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  let my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
  if (mx || my) {
    const len = Math.hypot(mx, my); mx /= len; my /= len;
    p.x = clamp(p.x + mx * sp * dt, 40, CONFIG.WORLD_W - 40);
    p.y = clamp(p.y + my * sp * dt, 80, CONFIG.WORLD_H - 30);
    p.face = mx !== 0 ? Math.sign(mx) : p.face;
  }
  if (p.swing > 0) p.swing -= dt;
  if (s.chopFlash > 0) s.chopFlash -= dt;
  // Hunger drains; empty hunger eats health. Berries are the fix.
  p.hunger = clamp(p.hunger - CONFIG.HUNGER_DRAIN_PER_S * dt, 0, 100);
  if (p.hunger <= 0) p.hp = clamp(p.hp - CONFIG.HUNGER_ZERO_HP_DRAIN * dt, 0, 100);
  // Campfire heals + burns wolves that come too close.
  let nearFire = false;
  for (const f of s.fires) {
    if (!f.lit) continue;
    if (dist(p.x, p.y, f.x, f.y) < CONFIG.FIRE_RADIUS) nearFire = true;
    for (const w of s.wolves) {
      const d = dist(w.x, w.y, f.x, f.y);
      if (d < CONFIG.FIRE_RADIUS) {
        w.hp -= CONFIG.FIRE_DPS * dt; w.burn = 0.3;
        w.state = 'flee';
      }
    }
  }
  if (nearFire && p.hp < 100) p.hp = clamp(p.hp + CONFIG.FIRE_HEAL_PER_S * dt, 0, 100);
  // Building in progress ticks up while the hammer is held.
  if (s.buildMode && input.build) {
    s.buildProgress += dt / 2.2; // ~2.2 s per structure
    if (s.buildProgress >= 1) finishBuild(s);
  }
  // Wolves: hunt the player, flee burning, die at the fire's edge.
  for (const w of s.wolves) {
    if (w.burn > 0) w.burn -= dt;
    if (w.attackCd > 0) w.attackCd -= dt;
    const d = dist(w.x, w.y, p.x, p.y);
    if (w.hp <= 0) continue;
    if (w.state === 'flee') {
      const dx = w.x - p.x, dy = w.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.x += (dx / l) * CONFIG.WOLF_SPEED * 1.25 * dt;
      w.y += (dy / l) * CONFIG.WOLF_SPEED * 1.25 * dt;
      if (d > 520) { w.state = 'gone'; s.stats.wolvesRepelled += 1; addMessage(s, 'Grey Wolf repelled! (+1)'); }
      continue;
    }
    if (d > 26) {
      const dx = p.x - w.x, dy = p.y - w.y, l = Math.hypot(dx, dy) || 1;
      w.x += (dx / l) * CONFIG.WOLF_SPEED * dt;
      w.y += (dy / l) * CONFIG.WOLF_SPEED * dt;
    } else if (w.attackCd <= 0) {
      p.hp = clamp(p.hp - CONFIG.WOLF_DAMAGE, 0, 100);
      w.attackCd = 1.1; s.shake = 0.25;
      addMessage(s, `Grey Wolf bites! −${CONFIG.WOLF_DAMAGE} HP (now ${Math.round(p.hp)})`);
    }
    // Torch in hand pushes a close wolf back a little.
    if (p.tool === 'torch' && d < 90) {
      const dx = w.x - p.x, dy = w.y - p.y, l = Math.hypot(dx, dy) || 1;
      w.x += (dx / l) * 40 * dt; w.y += (dy / l) * 40 * dt;
    }
  }
  s.wolves = s.wolves.filter((w) => w.hp > 0 && w.state !== 'gone');
  // Rabbits hop away from the player.
  for (const r of s.rabbits) {
    const d = dist(r.x, r.y, p.x, p.y);
    if (d < CONFIG.RABBIT_FLEE_DIST) {
      const dx = r.x - p.x, dy = r.y - p.y, l = Math.hypot(dx, dy) || 1;
      r.x = clamp(r.x + (dx / l) * 130 * dt, 50, CONFIG.WORLD_W - 50);
      r.y = clamp(r.y + (dy / l) * 130 * dt, 90, CONFIG.WORLD_H - 40);
    }
  }
  // A caught rabbit is replaced after a while — the hunt never runs dry.
  if (s.rabbitRespawn > 0) {
    s.rabbitRespawn -= dt;
    if (s.rabbitRespawn <= 0 && s.rabbits.length < 5) spawnRabbit(s);
  }
  // Berry bushes regrow.
  for (const b of s.bushes) {
    if (b.berries === 0) {
      b.regrow -= dt;
      if (b.regrow <= 0) b.berries = CONFIG.BERRIES_PER_BUSH;
    }
  }
  // Particles + floaters decay.
  for (const pt of s.particles) { pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.vy += 260 * dt; pt.life -= dt; }
  s.particles = s.particles.filter((pt) => pt.life > 0);
  for (const f of s.floaters) { f.y -= 22 * dt; f.life -= dt; }
  s.floaters = s.floaters.filter((f) => f.life > 0);
  if (s.shake > 0) s.shake -= dt;
  if (p.hp <= 0) { s.gameOver = true; addMessage(s, `Ash did not survive Day ${s.day}.`); }
  if (s.day >= 4 && !night) s.won = true;
}

// ---- Deterministic screenshot staging -------------------------------------
// Each shot is a fully-built state: same seed, same numbers, every retake.
export function stageShot(name, seed = 1) {
  const s = newGame(seed);
  const p = s.player;
  if (name === 'dusk') {
    s.day = 1; s.dayFrac = 0.60; // orange twilight — DUSK, before true night
    p.x = 800; p.y = 520; p.face = -1; p.tool = 'torch';
    p.inv = { wood: 9, stone: 4, berries: 2, meat: 1 };
    p.hp = 74; p.hunger = 62;
    s.stats.woodGathered = 22; s.stats.wolvesRepelled = 1;
    s.fires[0].x = 800; s.fires[0].y = 470;
    // One Grey Wolf at the treeline, stalking the camp — the first threat.
    s.wolves = [];
    spawnWolf(s, 600, 440);
    s.wolvesSpawnedTonight = 99; // staging is fixed: step() must not add more
    // A hero pine, big and close, frames the wolf at the treeline.
    const hero = s.trees.find((t) => t.kind === 'pine' && t.x > 480 && t.x < 660 && t.y > 330 && t.y < 470) || s.trees[0];
    hero.x = 560; hero.y = 400; hero.size = 1.7;
    // A rabbit grazes within sight of the camp — the hunt is on screen.
    s.rabbits[0].x = 880; s.rabbits[0].y = 560;
    addMessage(s, 'A Rabbit grazes nearby — catch it with the Stone Axe (1)!');
    addMessage(s, 'Dusk falls — a Grey Wolf stalks the treeline…');
    return s;
  }
  if (name === 'night-wolves') {
    s.day = 1; s.dayFrac = 0.78; // deep night
    p.x = 800; p.y = 520; p.face = -1; p.tool = 'torch';
    p.inv = { wood: 9, stone: 4, berries: 2, meat: 0 };
    p.hp = 74; p.hunger = 62;
    s.stats.woodGathered = 22; s.stats.wolvesRepelled = 1;
    s.fires[0].x = 800; s.fires[0].y = 470;
    s.wolves = [];
    spawnWolf(s, 640, 470); spawnWolf(s, 960, 560);
    s.wolves[0].hp = 22; s.wolves[1].hp = 30;
    s.wolvesSpawnedTonight = 99; // staging is fixed: step() must not add more
    addMessage(s, 'A Grey Wolf howls in the dark…');
    return s;
  }
  if (name === 'build-craft') {
    s.day = 2; s.dayFrac = 0.34;
    p.x = 780; p.y = 540; p.face = 1; p.tool = 'hammer';
    p.inv = { wood: 11, stone: 6, berries: 5, meat: 0 };
    p.hp = 88; p.hunger = 71;
    s.stats.woodGathered = 31; s.stats.wolvesRepelled = 2; s.stats.daysSurvived = 1;
    s.fires[0].x = 760; s.fires[0].y = 470;
    s.walls = [
      { id: 0, x: 700, y: 430, hp: 40 },
      { id: 1, x: 760, y: 420, hp: 40 },
      { id: 2, x: 820, y: 430, hp: 40 },
    ];
    s.buildMode = 'wall';
    s.buildTarget = { x: 880, y: 440 };
    s.buildProgress = 0.62; // wall 62% built — progress bar reads on screen
    addMessage(s, 'Raising a Wooden Wall — 62%… hold F to finish it.');
    return s;
  }
  // dawn-victory — Day 4, the camp stands at dawn: Ash survived Pinewood.
  s.day = 4; s.dayFrac = 0.02; s.won = true;
  p.x = 820; p.y = 560; p.face = 1; p.tool = 'axe';
  p.inv = { wood: 16, stone: 10, berries: 6, meat: 2 };
  p.hp = 97; p.hunger = 88;
  s.stats = { woodGathered: 58, stoneGathered: 22, berriesPicked: 15, wolvesRepelled: 7, daysSurvived: 3, treesFelled: 12, rabbitsCaught: 2 };
  s.fires[0].x = 780; s.fires[0].y = 470;
  s.fires.push({ id: 1, x: 900, y: 480, lit: true, fuel: 100 });
  s.walls = [
    { id: 0, x: 700, y: 430, hp: 40 }, { id: 1, x: 760, y: 420, hp: 40 },
    { id: 2, x: 820, y: 420, hp: 40 }, { id: 3, x: 880, y: 430, hp: 40 },
    { id: 4, x: 700, y: 540, hp: 40 }, { id: 5, x: 900, y: 540, hp: 40 },
  ];
  s.rabbits[0].x = 980; s.rabbits[0].y = 620; // a rabbit grazes by the standing camp
  addMessage(s, 'Day 4 dawn — Ash survived Pinewood!');
  return s;
}

export function snapshot(s) {
  return JSON.stringify({ day: s.day, dayFrac: +s.dayFrac.toFixed(4), px: Math.round(s.player.x), py: Math.round(s.player.y), hp: Math.round(s.player.hp), hunger: Math.round(s.player.hunger), inv: s.player.inv, trees: s.trees.length, rabbits: s.rabbits.length, wolves: s.wolves.length, stats: s.stats });
}
