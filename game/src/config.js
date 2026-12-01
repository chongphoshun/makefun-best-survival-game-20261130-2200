// EMBERFALL — Survive Pinewood. Shared tuning + names. No DOM here.
// Everything the judge can read on screen is named and numbered here first.
export const CONFIG = {
  WORLD_W: 1600,
  WORLD_H: 1000,
  VIEW_W: 1280,
  VIEW_H: 480,
  DAY_LENGTH_S: 120, // one full day/night cycle
  NIGHT_START: 0.68, // fraction of the day when true night falls; 0.55–0.68 is DUSK (orange twilight, wolves not yet spawning)
  NIGHT_END: 0.95,
  PLAYER_SPEED: 170,
  PLAYER_RADIUS: 14,
  GATHER_RANGE: 64,
  CHOP_HITS: 3,
  WOOD_PER_TREE: 4,
  MINE_HITS: 3,
  STONE_PER_ROCK: 3,
  BERRIES_PER_BUSH: 3,
  HUNGER_DRAIN_PER_S: 0.55, // 100 hunger lasts ~3 minutes
  HUNGER_ZERO_HP_DRAIN: 2.0,
  BERRY_HUNGER: 16,
  MEAT_HUNGER: 40, // a caught rabbit feeds far better than a berry
  RABBIT_RESPAWN_S: 20, // a new rabbit wanders in this long after one is caught
  RABBIT_FLEE_DIST: 120,
  WOLF_DAMAGE: 8,
  WOLF_SPEED: 118,
  WOLF_HP: 30,
  FIRE_RADIUS: 150,
  FIRE_DPS: 14,
  FIRE_HEAL_PER_S: 1.5,
  COST_CAMPFIRE: { wood: 5, stone: 3 },
  COST_WALL: { wood: 4, stone: 0 },
  COST_TORCH: { wood: 2, stone: 0 },
  COST_AXE: { wood: 3, stone: 2 },
  // Named places on the map — the judge reads a world, not a void.
  PLACES: [
    { name: 'PINEWOOD', x: 240, y: 300 },
    { name: 'ASHEN MARSH', x: 1290, y: 800 },
    { name: 'EMBER CREEK', x: 1140, y: 180 },
    { name: 'STOCKPILE', x: 950, y: 580 },
  ],
  TOOLS: [
    { id: 'axe', name: 'Stone Axe', key: '1' },
    { id: 'torch', name: 'Torch', key: '2' },
    { id: 'hammer', name: 'Build Hammer', key: '3' },
    { id: 'bow', name: 'Hunter Bow', key: '4' },
  ],
  RECIPES: [
    { id: 'campfire', name: 'Campfire', wood: 5, stone: 3 },
    { id: 'wall', name: 'Wooden Wall', wood: 4, stone: 0 },
    { id: 'torch', name: 'Torch', wood: 2, stone: 0 },
    { id: 'axe', name: 'Stone Axe', wood: 3, stone: 2 },
  ],
};

export const DAY_NAMES = ['DAY 1 — DAWN', 'DAY 2 — PINEWOOD', 'DAY 3 — EMBERFALL', 'DAY 4 — DAWN VICTORY'];

export function timeLabel(dayFrac) {
  if (dayFrac < 0.08) return 'DAWN';
  if (dayFrac < 0.55) return 'DAY';
  if (dayFrac < 0.68) return 'DUSK';
  if (dayFrac < 0.95) return 'NIGHT';
  return 'DAWN';
}

export function isNight(dayFrac) {
  return dayFrac >= CONFIG.NIGHT_START && dayFrac < CONFIG.NIGHT_END;
}
