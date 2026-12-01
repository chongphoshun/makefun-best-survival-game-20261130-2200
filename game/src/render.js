// EMBERFALL — canvas rendering + HUD. Draws the world top-down; the HUD
// (health, hunger, day, inventory, tools) is painted on every frame, so it
// is present in every screenshot by construction.
import { CONFIG, timeLabel, isNight } from './config.js';
import { hash2, clamp } from './rng.js';

const GRASS_A = '#5d8a44', GRASS_B = '#547e3d', MARSH = '#6d6b3a', RIVER = '#3f7fa8';

export function drawWorld(ctx, s, cam, W, H) {
  const night = isNight(s.dayFrac);
  const dusk = !night && s.dayFrac > 0.55; // orange twilight before true night
  // Sky-tinted ground: day green, dusk warm orange, night deep blue-green.
  const g = ctx.createLinearGradient(0, 0, 0, H);
  if (night) { g.addColorStop(0, '#1c2b3a'); g.addColorStop(1, '#24382c'); }
  else if (dusk) { g.addColorStop(0, '#dd8a3e'); g.addColorStop(1, '#977a44'); }
  else { g.addColorStop(0, '#7fae56'); g.addColorStop(1, '#5d8a44'); }
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // Ground texture: deterministic speckles + place tinting. At dusk the
  // tiles go faint so the orange light reads instead of the green grass.
  const tx0 = Math.floor(cam.x / 48), ty0 = Math.floor(cam.y / 48);
  for (let ty = ty0; ty < ty0 + H / 48 + 2; ty++) {
    for (let tx = tx0; tx < tx0 + W / 48 + 2; tx++) {
      const wx = tx * 48, wy = ty * 48;
      const h = hash2(tx, ty, s.seed);
      const inMarsh = wx > 1150 && wy > 640;
      const inRiver = wx >= 1104 && wx < 1152;
      if (inMarsh) { ctx.fillStyle = MARSH; ctx.fillRect(wx - cam.x, wy - cam.y, 48, 48); }
      else if (inRiver) { ctx.fillStyle = RIVER; ctx.fillRect(wx - cam.x, wy - cam.y, 48, 48); }
      else {
        ctx.fillStyle = h > 0.5 ? GRASS_A : GRASS_B;
        ctx.globalAlpha = dusk ? 0.3 : 0.5; ctx.fillRect(wx - cam.x, wy - cam.y, 48, 48); ctx.globalAlpha = 1;
      }
      if (h > 0.82 && !inRiver) { // grass tuft / flower
        ctx.fillStyle = inMarsh ? '#8a7a3a' : '#6fa34f';
        ctx.fillRect(wx - cam.x + 12 + h * 20, wy - cam.y + 14, 3, 7);
        ctx.fillRect(wx - cam.x + 18 + h * 14, wy - cam.y + 20, 3, 6);
      }
    }
  }
  // Low dusk sun: a fixed warm glow at the top-left of the frame, so the
  // twilight reads instantly even before the eye finds the clock.
  if (dusk) {
    const sg = ctx.createRadialGradient(170, 60, 10, 170, 60, 230);
    sg.addColorStop(0, 'rgba(255,170,80,0.42)'); sg.addColorStop(1, 'rgba(255,170,80,0)');
    ctx.fillStyle = sg; ctx.fillRect(0, 0, W, H);
  }
  // River banks.
  ctx.fillStyle = '#c9b078';
  ctx.fillRect(1100 - cam.x, 0, 6, H); ctx.fillRect(1152 - cam.x, 0, 6, H);
  // Place labels, painted on the ground.
  ctx.textAlign = 'center';
  for (const pl of CONFIG.PLACES) {
    const sx = pl.x - cam.x, sy = pl.y - cam.y;
    if (sx < -80 || sx > W + 80 || sy < -30 || sy > H + 30) continue;
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = night ? 'rgba(220,230,240,0.75)' : 'rgba(30,45,25,0.55)';
    ctx.fillText(pl.name, sx, sy);
    ctx.fillRect(sx - 26, sy + 5, 52, 2);
  }
  // Night darkness + fire/torch glow — drawn BEFORE the entities so Ash and
  // the wolves stay crisp and legible in the dark (glow lights the ground,
  // darkness never washes out the characters).
  if (night) {
    ctx.fillStyle = 'rgba(8,14,28,0.55)'; ctx.fillRect(0, 0, W, H);
    for (const f of s.fires) {
      if (!f.lit) continue;
      const fx = f.x - cam.x, fy = f.y - cam.y;
      const rg = ctx.createRadialGradient(fx, fy, 8, fx, fy, CONFIG.FIRE_RADIUS * 1.5);
      rg.addColorStop(0, 'rgba(255,190,80,0.55)'); rg.addColorStop(1, 'rgba(255,190,80,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(fx, fy, CONFIG.FIRE_RADIUS * 1.5, 0, 6.29); ctx.fill();
    }
    if (s.player.tool === 'torch') {
      const px = s.player.x - cam.x, py = s.player.y - cam.y;
      const rg = ctx.createRadialGradient(px, py, 6, px, py, 130);
      rg.addColorStop(0, 'rgba(255,200,100,0.45)'); rg.addColorStop(1, 'rgba(255,200,100,0)');
      ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(px, py, 130, 0, 6.29); ctx.fill();
    }
  }
  // Sort drawables by y so nearer things overlap farther ones.
  const items = [];
  for (const t of s.trees) if (t.hp > 0) items.push({ y: t.y, f: () => drawTree(ctx, t, cam, s) });
  for (const r of s.rocks) if (r.hp > 0) items.push({ y: r.y, f: () => drawRock(ctx, r, cam) });
  for (const b of s.bushes) items.push({ y: b.y, f: () => drawBush(ctx, b, cam) });
  for (const w of s.walls) items.push({ y: w.y, f: () => drawWall(ctx, w, cam) });
  for (const f of s.fires) items.push({ y: f.y, f: () => drawFire(ctx, f, cam, s) });
  for (const r of s.rabbits) items.push({ y: r.y, f: () => drawRabbit(ctx, r, cam) });
  for (const w of s.wolves) items.push({ y: w.y, f: () => drawWolf(ctx, w, cam, s) });
  items.push({ y: s.player.y, f: () => drawPlayer(ctx, s, cam) });
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.f();
  // Build ghost + progress bar.
  if (s.buildMode && s.buildTarget) {
    const gx = s.buildTarget.x - cam.x, gy = s.buildTarget.y - cam.y;
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = s.buildMode === 'campfire' ? '#c96a2e' : '#a4713a';
    ctx.fillRect(gx - 26, gy - 22, 52, 30);
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#111'; ctx.fillRect(gx - 30, gy - 34, 60, 9);
    ctx.fillStyle = '#f5b942'; ctx.fillRect(gx - 29, gy - 33, 58 * s.buildProgress, 7);
    label(ctx, `${s.buildMode === 'campfire' ? 'Campfire' : 'Wooden Wall'} ${Math.round(s.buildProgress * 100)}%`, gx, gy - 40, '#fff');
  }
  // Particles.
  for (const pt of s.particles) {
    ctx.globalAlpha = clamp(pt.life * 2, 0, 1);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - cam.x - pt.size / 2, pt.y - cam.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;
  // Chop flash ring on the tree being hit.
  if (s.chopFlash > 0 && s.player.swingTarget) {
    const t = s.trees.find((x) => x.id === s.player.swingTarget.id);
    if (t) {
      ctx.strokeStyle = `rgba(255,220,90,${clamp(s.chopFlash * 6, 0, 1)})`;
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(t.x - cam.x, t.y - cam.y - 18, 30, 0, 6.29); ctx.stroke();
    }
  }
}

function label(ctx, text, x, y, color) {
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.65)';
  ctx.fillText(text, x + 1, y + 1);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawTree(ctx, t, cam, s) {
  const x = t.x - cam.x, y = t.y - cam.y, k = t.size;
  const sway = Math.sin(s.time * 0.9 + t.sway) * 2;
  // shadow grounds the tree — nothing floats.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, 16 * k, 5 * k, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#6b4423'; ctx.fillRect(x - 4 * k, y - 16 * k, 8 * k, 18 * k);
  if (t.kind === 'dead') {
    ctx.strokeStyle = '#4a3a28'; ctx.lineWidth = 3 * k;
    ctx.beginPath(); ctx.moveTo(x, y - 14 * k); ctx.lineTo(x - 8 * k + sway, y - 34 * k); ctx.moveTo(x, y - 20 * k); ctx.lineTo(x + 9 * k, y - 40 * k); ctx.stroke();
    return;
  }
  const greens = ['#2e6b2f', '#3a7d33', '#2a5e2b'];
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = greens[i];
    const w = (30 - i * 8) * k, top = y - (52 - i * 14) * k;
    ctx.beginPath();
    ctx.moveTo(x + sway * (i + 1) * 0.4 - w / 2, top + 18 * k);
    ctx.lineTo(x + sway * (i + 1) * 0.4, top);
    ctx.lineTo(x + sway * (i + 1) * 0.4 + w / 2, top + 18 * k);
    ctx.closePath(); ctx.fill();
  }
  // HP pips while being chopped.
  if (t.hp < t.maxHp) {
    ctx.fillStyle = '#111'; ctx.fillRect(x - 16, y - 62 * k, 32, 6);
    ctx.fillStyle = '#f5b942'; ctx.fillRect(x - 15, y - 61 * k, 30 * (t.hp / t.maxHp), 4);
  }
}

function drawRock(ctx, r, cam) {
  const x = r.x - cam.x, y = r.y - cam.y, k = r.size;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, 18 * k, 5 * k, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#8b939e';
  ctx.beginPath(); ctx.moveTo(x - 18 * k, y); ctx.lineTo(x - 8 * k, y - 18 * k); ctx.lineTo(x + 10 * k, y - 16 * k); ctx.lineTo(x + 18 * k, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#aab2bd';
  ctx.beginPath(); ctx.moveTo(x - 8 * k, y - 18 * k); ctx.lineTo(x + 2 * k, y - 22 * k); ctx.lineTo(x + 10 * k, y - 16 * k); ctx.closePath(); ctx.fill();
  if (r.hp < r.maxHp) {
    ctx.fillStyle = '#111'; ctx.fillRect(x - 16, y - 30 * k, 32, 6);
    ctx.fillStyle = '#9fc3e8'; ctx.fillRect(x - 15, y - 29 * k, 30 * (r.hp / r.maxHp), 4);
  }
}

function drawBush(ctx, b, cam) {
  const x = b.x - cam.x, y = b.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, 15, 4, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2f6b2a';
  ctx.beginPath(); ctx.arc(x - 8, y - 6, 10, 0, 6.29); ctx.arc(x + 8, y - 6, 10, 0, 6.29); ctx.arc(x, y - 12, 11, 0, 6.29); ctx.fill();
  if (b.berries > 0) {
    ctx.fillStyle = '#e5484d';
    for (let i = 0; i < b.berries; i++) {
      ctx.beginPath(); ctx.arc(x - 9 + i * 8, y - 8 - (i % 2) * 5, 3.4, 0, 6.29); ctx.fill();
    }
  }
}

function drawWall(ctx, w, cam) {
  const x = w.x - cam.x, y = w.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x - 26, y + 6, 52, 5);
  ctx.fillStyle = '#a4713a'; ctx.fillRect(x - 26, y - 24, 52, 30);
  ctx.fillStyle = '#8a5a2b';
  for (let i = -20; i <= 20; i += 13) ctx.fillRect(x + i, y - 24, 3, 30);
  ctx.fillStyle = '#c99a5b'; ctx.fillRect(x - 26, y - 24, 52, 4);
}

function drawFire(ctx, f, cam, s) {
  const x = f.x - cam.x, y = f.y - cam.y;
  const flick = Math.sin(s.time * 9 + f.id * 2) * 3 + Math.sin(s.time * 17) * 2;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 4, 20, 6, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a7d84';
  ctx.beginPath(); ctx.arc(x - 14, y, 7, 0, 6.29); ctx.arc(x + 14, y, 7, 0, 6.29); ctx.arc(x, y + 3, 7, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5a4632'; ctx.fillRect(x - 16, y - 4, 32, 5);
  // Flame: three layered tongues, animated by seeded time.
  ctx.fillStyle = '#e8542f';
  ctx.beginPath(); ctx.moveTo(x - 11, y - 2); ctx.quadraticCurveTo(x - 8, y - 26 + flick, x + flick * 0.4, y - 34 + flick); ctx.quadraticCurveTo(x + 9, y - 24, x + 11, y - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#f5a623';
  ctx.beginPath(); ctx.moveTo(x - 7, y - 2); ctx.quadraticCurveTo(x - 5, y - 18 + flick * 0.6, x, y - 24 + flick * 0.6); ctx.quadraticCurveTo(x + 6, y - 16, x + 7, y - 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffe08a';
  ctx.beginPath(); ctx.moveTo(x - 3.5, y - 2); ctx.quadraticCurveTo(x - 2, y - 12, x, y - 15); ctx.quadraticCurveTo(x + 3, y - 10, x + 3.5, y - 2); ctx.closePath(); ctx.fill();
  label(ctx, 'CAMPFIRE', x, y - 42, '#ffd98a');
}

function drawRabbit(ctx, r, cam) {
  const x = r.x - cam.x, y = r.y - cam.y;
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath(); ctx.ellipse(x, y + 2, 9, 3, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#cfc4b0';
  ctx.beginPath(); ctx.ellipse(x, y - 4, 10, 7, 0, 0, 6.29); ctx.fill();
  ctx.fillRect(x - 4, y - 14, 3, 9); ctx.fillRect(x + 1, y - 14, 3, 9);
  label(ctx, 'RABBIT', x, y - 20, '#e8dcc8');
}

function drawWolf(ctx, w, cam, s) {
  const x = w.x - cam.x, y = w.y - cam.y;
  const dir = w.x < s.player.x ? 1 : -1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 3, 20, 5, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = w.burn > 0 ? '#8a6a5a' : '#6e7681';
  ctx.beginPath(); ctx.ellipse(x, y - 8, 22, 11, 0, 0, 6.29); ctx.fill(); // body
  ctx.beginPath(); ctx.arc(x + dir * 20, y - 14, 10, 0, 6.29); ctx.fill(); // head
  ctx.beginPath(); ctx.moveTo(x + dir * 16, y - 22); ctx.lineTo(x + dir * 20, y - 30); ctx.lineTo(x + dir * 24, y - 21); ctx.closePath(); ctx.fill(); // ear
  ctx.fillStyle = '#3a3f47'; ctx.fillRect(x + dir * 26, y - 12, 8, 5); // snout
  // Eyes glow at night — the threat reads in the dark.
  ctx.fillStyle = isNight(s.dayFrac) ? '#ff5a3c' : '#ffd23c';
  ctx.beginPath(); ctx.arc(x + dir * 22, y - 16, 2.2, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#4a4f57';
  ctx.fillRect(x - 16, y - 2, 4, 12); ctx.fillRect(x - 4, y - 2, 4, 12); ctx.fillRect(x + 8, y - 2, 4, 12); ctx.fillRect(x + 16, y - 2, 4, 12);
  if (w.hp < 30) {
    ctx.fillStyle = '#111'; ctx.fillRect(x - 18, y - 34, 36, 5);
    ctx.fillStyle = '#e5484d'; ctx.fillRect(x - 17, y - 33, 34 * (w.hp / 30), 3);
  }
  label(ctx, 'GREY WOLF', x, y - 40, '#ffb3a0');
}

function drawPlayer(ctx, s, cam) {
  const p = s.player;
  const x = p.x - cam.x, y = p.y - cam.y;
  const bob = Math.sin(s.time * 8) * 1.5;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 4, 15, 4.5, 0, 0, 6.29); ctx.fill();
  // Cloak body, head, hood.
  ctx.fillStyle = '#3b6ea5';
  ctx.beginPath(); ctx.moveTo(x - 11, y + 2); ctx.lineTo(x - 8, y - 16 + bob * 0.3); ctx.lineTo(x + 8, y - 16 + bob * 0.3); ctx.lineTo(x + 11, y + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(x, y - 20, 8, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2c5282';
  ctx.beginPath(); ctx.arc(x, y - 22, 9, Math.PI, 0); ctx.fill();
  // Tool in hand: axe / torch / hammer / bow.
  const hx = x + p.face * 14, hy = y - 8;
  if (p.tool === 'axe') {
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hy + 8); ctx.lineTo(hx + p.face * 6, hy - 10); ctx.stroke();
    ctx.fillStyle = '#b9c2cc';
    ctx.beginPath(); ctx.arc(hx + p.face * 7, hy - 11, 6, 0, 6.29); ctx.fill();
  } else if (p.tool === 'torch') {
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hy + 8); ctx.lineTo(hx, hy - 8); ctx.stroke();
    ctx.fillStyle = '#f5a623';
    ctx.beginPath(); ctx.arc(hx, hy - 12, 5 + Math.sin(s.time * 10) * 1.5, 0, 6.29); ctx.fill();
  } else if (p.tool === 'hammer') {
    ctx.strokeStyle = '#6b4423'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(hx, hy + 8); ctx.lineTo(hx, hy - 10); ctx.stroke();
    ctx.fillStyle = '#8a5a2b'; ctx.fillRect(hx - 7, hy - 14, 14, 7);
  } else {
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.arc(hx + p.face * 8, hy - 2, 10, -1.2, 1.2); ctx.stroke();
  }
  // Swing arc while gathering.
  if (p.swing > 0) {
    ctx.strokeStyle = 'rgba(255,230,140,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y - 10, 26, p.face > 0 ? -0.9 : Math.PI - 0.9, p.face > 0 ? 0.9 : Math.PI + 0.9); ctx.stroke();
  }
  label(ctx, 'ASH', x, y - 36, '#fff');
}

// ---- HUD: top bar + inventory strip + messages. Always on. ---------------
export function drawHUD(ctx, s, W, H) {
  const p = s.player;
  const night = isNight(s.dayFrac);
  // Top bar.
  ctx.fillStyle = 'rgba(12,18,14,0.88)'; ctx.fillRect(0, 0, W, 46);
  ctx.fillStyle = '#f5b942'; ctx.fillRect(0, 46, W, 2);
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.font = 'bold 19px system-ui, sans-serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText('EMBERFALL', 14, 24);
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.fillStyle = '#cfe3c0';
  ctx.fillText('SURVIVE PINEWOOD', 128, 25);
  // Day + clock.
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`DAY ${s.day} · ${timeLabel(s.dayFrac)}`, 300, 24);
  ctx.fillStyle = '#222'; ctx.fillRect(452, 17, 90, 12);
  ctx.fillStyle = night ? '#2b3a6b' : '#f5b942';
  ctx.fillRect(453, 18, 88 * s.dayFrac, 10);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText(night ? 'NIGHT' : 'DAY', 548, 24);
  // HP bar.
  bar(ctx, 590, 12, 150, 10, p.hp / 100, '#e5484d', `HP ${Math.round(p.hp)}/100`);
  // Hunger bar.
  bar(ctx, 590, 30, 150, 10, p.hunger / 100, '#f5a623', `HUNGER ${Math.round(p.hunger)}/100`);
  // Inventory strip.
  ctx.font = 'bold 14px system-ui, sans-serif';
  ctx.fillStyle = '#fff';
  ctx.fillText(`Wood x${p.inv.wood}`, 770, 17);
  ctx.fillText(`Stone x${p.inv.stone}`, 770, 35);
  ctx.fillText(`Berries x${p.inv.berries} · Meat x${p.inv.meat}`, 920, 17);
  ctx.fillText(`Wolves repelled ${s.stats.wolvesRepelled}`, 920, 35);
  // Tool slots 1–4.
  const tools = CONFIG.TOOLS;
  tools.forEach((t, i) => {
    const x = 1090 + i * 44;
    ctx.fillStyle = p.tool === t.id ? '#f5b942' : '#2a332a';
    ctx.fillRect(x, 8, 40, 30);
    ctx.strokeStyle = p.tool === t.id ? '#fff' : '#556'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, 8.5, 39, 29);
    ctx.fillStyle = p.tool === t.id ? '#111' : '#dfe8d8';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(t.key, x + 20, 17);
    ctx.font = '9px system-ui, sans-serif';
    ctx.fillText(t.name.split(' ')[0], x + 20, 30);
  });
  ctx.textAlign = 'left';
  // Bottom hint line.
  ctx.fillStyle = 'rgba(12,18,14,0.8)'; ctx.fillRect(0, H - 22, W, 22);
  ctx.fillStyle = '#dfe8d8'; ctx.font = '12px system-ui, sans-serif';
  ctx.fillText('WASD move · Click gather / hunt · E eat food · F build Campfire (5 Wood + 3 Stone) · 1–4 tools', 12, H - 11);
  // Messages, top-left under the bar.
  ctx.font = 'bold 12px system-ui, sans-serif';
  s.messages.slice(0, 3).forEach((m, i) => {
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(m.text).width + 16;
    ctx.fillRect(12, 56 + i * 22, w, 18);
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText(m.text, 20, 65 + i * 22);
  });
  // Crafting rail (right edge, slim: ~9% of frame width).
  const rx = W - 116;
  ctx.fillStyle = 'rgba(12,18,14,0.82)'; ctx.fillRect(rx, 60, 108, 118);
  ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.fillText('CRAFT', rx + 8, 74);
  ctx.font = '10px system-ui, sans-serif';
  CONFIG.RECIPES.forEach((r, i) => {
    const y = 92 + i * 24;
    const afford = p.inv.wood >= r.wood && p.inv.stone >= r.stone;
    ctx.fillStyle = afford ? '#dfe8d8' : '#8a8f88';
    ctx.fillText(`${r.name}`, rx + 8, y);
    ctx.fillStyle = afford ? '#f5b942' : '#777';
    ctx.fillText(`${r.wood}W ${r.stone}S`, rx + 8, y + 10);
  });
  // Stats strip for the dawn-victory shot (drawn only when stats panel is on).
  if (s.showStats) {
    ctx.fillStyle = 'rgba(12,18,14,0.88)'; ctx.fillRect(12, H - 140, 250, 110);
    ctx.fillStyle = '#ffd98a'; ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.fillText(s.won ? 'CAMP REPORT — DAY 4 · VICTORY' : `CAMP REPORT — DAY ${s.day}`, 22, H - 122);
    ctx.fillStyle = '#fff'; ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`Days survived: ${s.stats.daysSurvived + 1}`, 22, H - 104);
    ctx.fillText(`Wolves repelled: ${s.stats.wolvesRepelled}`, 22, H - 88);
    ctx.fillText(`Wood gathered: ${s.stats.woodGathered}`, 22, H - 72);
    ctx.fillText(`Trees felled: ${s.stats.treesFelled}`, 22, H - 56);
    ctx.fillText(`Rabbits caught: ${s.stats.rabbitsCaught}`, 22, H - 40);
  }
  // Victory banner: dawn of Day 4, the camp stands.
  if (s.won) {
    ctx.fillStyle = 'rgba(245,185,66,0.95)'; ctx.fillRect((W - 480) / 2, 56, 480, 26);
    ctx.fillStyle = '#1a1408'; ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('DAWN OF DAY 4 — ASH SURVIVED PINEWOOD', W / 2, 70);
    ctx.textAlign = 'left';
  }
  // Game over banner (never in screenshots, but real in play).
  if (s.gameOver) {
    ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`ASH DID NOT SURVIVE DAY ${s.day}`, W / 2, H / 2 - 10);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press R to try again in Pinewood', W / 2, H / 2 + 24);
    ctx.textAlign = 'left';
  }
}

function bar(ctx, x, y, w, h, frac, color, text) {
  ctx.fillStyle = '#1a1a1a'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color; ctx.fillRect(x + 1, y + 1, (w - 2) * clamp(frac, 0, 1), h - 2);
  ctx.fillStyle = '#fff'; ctx.font = 'bold 9px system-ui, sans-serif';
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + 4, y + h / 2 + 0.5);
}
