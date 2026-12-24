// render.js — painting DRIFTVALE. The terrain is pre-rendered once onto
// an off-screen canvas (biomes, river, roads, bridges); each frame the
// camera window is blitted and the living things — trees, houses, the
// traveller, the sky-skiff, villagers — are drawn in depth order, then
// the HUD, minimap, big map and title screens go on top.

import { WORLD_W, WORLD_H, LANDMARKS, ROADS, RIVER, LAKE, BRIDGES, elevation, roadDistance } from './world.js';
import { clamp, lerp, dist } from './random.js';

export const VIEW_W = 1280;
export const VIEW_H = 720;

function path(ctx, line) {
  ctx.beginPath();
  ctx.moveTo(line[0][0], line[0][1]);
  for (let i = 1; i < line.length - 1; i++) {
    const mx = (line[i][0] + line[i + 1][0]) / 2;
    const my = (line[i][1] + line[i + 1][1]) / 2;
    ctx.quadraticCurveTo(line[i][0], line[i][1], mx, my);
  }
  const last = line[line.length - 1];
  ctx.lineTo(last[0], last[1]);
}

// ---- terrain: painted once, blitted forever -----------------------------
export function paintTerrain(world) {
  const c = document.createElement('canvas');
  c.width = WORLD_W; c.height = WORLD_H;
  const ctx = c.getContext('2d');

  // Base meadow with soft biome patches from the noise field.
  ctx.fillStyle = '#69b84a';
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  const step = 60;
  for (let y = 0; y < WORLD_H; y += step) {
    for (let x = 0; x < WORLD_W; x += step) {
      const n = world.noise(x / WORLD_W, y / WORLD_H);
      const e = elevation(x, y);
      let colour = null;
      if (e > 0.55) colour = '#e8eef4';                    // snowfields
      else if (e > 0.38) colour = '#9aa5a1';               // bare rock
      else if (e > 0.24) colour = '#7fae62';               // high pasture
      else if (n > 0.62) colour = '#4e9440';               // forest floor
      else if (n > 0.52) colour = '#5da849';
      else if (n < 0.34) colour = '#86c95c';               // sunny meadow
      else if (n < 0.42) colour = '#79bf52';
      if (!colour) continue;
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.ellipse(x + step / 2, y + step / 2, step * 0.85, step * 0.7, n * 3, 0, 6.29);
      ctx.fill();
    }
  }
  // Sandy shore around the lake and the southern sea edge.
  ctx.fillStyle = '#ecd28f';
  ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, LAKE.rx + 34, LAKE.ry + 30, 0, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.ellipse(3320, 2280, 520, 300, -0.4, 0, 6.29); ctx.fill();

  // The river and lake, layered blues with a pale heart.
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  for (const [w, col] of [[118, '#3f8fc4'], [96, '#4fa8dc'], [58, '#74c4ea']]) {
    ctx.strokeStyle = col; ctx.lineWidth = w;
    path(ctx, RIVER); ctx.stroke();
  }
  for (const [rx, ry, col] of [[LAKE.rx, LAKE.ry, '#3f8fc4'], [LAKE.rx - 26, LAKE.ry - 22, '#4fa8dc'], [LAKE.rx - 90, LAKE.ry - 66, '#74c4ea']]) {
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.ellipse(LAKE.x, LAKE.y, rx, ry, 0, 0, 6.29); ctx.fill();
  }
  ctx.fillStyle = '#3f8fc4';
  ctx.beginPath(); ctx.ellipse(3380, 2320, 470, 260, -0.4, 0, 6.29); ctx.fill();
  // Waterfall foam where the river leaves the falls.
  ctx.fillStyle = 'rgba(255,255,255,.85)';
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * 6.28;
    ctx.beginPath();
    ctx.ellipse(1760 + Math.cos(a) * 52, 560 + Math.sin(a) * 30, 16, 8, a, 0, 6.29);
    ctx.fill();
  }

  // Roads: a dark edge, a warm dirt body, a pale centre line of wear.
  for (const road of ROADS) {
    for (const [w, col] of [[40, '#8a6b45'], [32, '#c9a468'], [20, '#dcbc82']]) {
      ctx.strokeStyle = col; ctx.lineWidth = w;
      path(ctx, road); ctx.stroke();
    }
  }
  // Village green and market square.
  ctx.fillStyle = '#d9bd85';
  ctx.beginPath(); ctx.ellipse(520, 1780, 96, 70, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#c9a468';
  ctx.beginPath(); ctx.ellipse(520, 1780, 58, 40, 0, 0, 6.29); ctx.fill();

  // Bridges: planks over the water where the roads cross.
  for (const b of BRIDGES) {
    ctx.save();
    ctx.translate(b.x, b.y); ctx.rotate(b.angle);
    ctx.fillStyle = '#7a5a38';
    ctx.fillRect(-86, -26, 172, 52);
    ctx.fillStyle = '#9c7748';
    for (let i = -5; i <= 5; i++) ctx.fillRect(i * 16 - 6, -24, 12, 48);
    ctx.fillStyle = '#5d4326';
    ctx.fillRect(-86, -30, 172, 7); ctx.fillRect(-86, 23, 172, 7);
    ctx.restore();
  }

  // Flowers and grass tufts, baked in.
  for (const f of world.flowers) {
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.s, 0, 6.29); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.arc(f.x, f.y, f.s * 0.4, 0, 6.29); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(46,110,44,.55)';
  ctx.lineWidth = 2;
  for (const t of world.tufts) {
    ctx.beginPath();
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + Math.sin(t.a) * t.s, t.y - t.s);
    ctx.moveTo(t.x + 3, t.y);
    ctx.lineTo(t.x + 3 + Math.sin(t.a + 0.4) * t.s, t.y - t.s * 0.8);
    ctx.stroke();
  }
  return c;
}

// ---- living things -------------------------------------------------------
function shadow(ctx, x, y, rx, ry) {
  ctx.fillStyle = 'rgba(20,40,25,.28)';
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, 6.29); ctx.fill();
}

export function drawTree(ctx, t, time) {
  const sway = Math.sin(time * 1.3 + t.sway) * 2.2;
  shadow(ctx, t.x + 8, t.y + 6, 26 * t.s, 9 * t.s);
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(t.x - 4 * t.s, t.y - 16 * t.s, 8 * t.s, 18 * t.s);
  if (t.pine) {
    const greens = ['#1f5c3a', '#276b45', '#2f7d50'];
    for (let i = 0; i < 3; i++) {
      const w = (40 - i * 10) * t.s, top = t.y - (34 + i * 24) * t.s;
      ctx.fillStyle = greens[i];
      ctx.beginPath();
      ctx.moveTo(t.x - w / 2 + sway * i * 0.4, top + 30 * t.s);
      ctx.lineTo(t.x + sway * (i + 1) * 0.4, top);
      ctx.lineTo(t.x + w / 2 + sway * i * 0.4, top + 30 * t.s);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const blobs = [[0, -44, 27], [-19, -32, 20], [19, -32, 20], [0, -26, 22]];
    for (const [dx, dy, r] of blobs) {
      ctx.fillStyle = `hsl(${104 + t.hue}, 48%, ${30 + r * 0.35}%)`;
      ctx.beginPath(); ctx.arc(t.x + dx * t.s + sway, t.y + dy * t.s, r * t.s, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,200,.20)';
    ctx.beginPath(); ctx.arc(t.x - 9 * t.s + sway, t.y - 52 * t.s, 12 * t.s, 0, 6.29); ctx.fill();
  }
}

export function drawHouse(ctx, h, time, isNight) {
  shadow(ctx, h.x + 10, h.y + h.h / 2 + 4, h.w * 0.62, 13);
  ctx.fillStyle = '#f3e5c8';
  ctx.fillRect(h.x - h.w / 2, h.y - h.h / 2, h.w, h.h);
  ctx.fillStyle = '#e2cda3';
  ctx.fillRect(h.x - h.w / 2, h.y + h.h / 2 - 9, h.w, 9);
  // Roof with a ridge line and eaves.
  ctx.fillStyle = h.roof;
  ctx.beginPath();
  ctx.moveTo(h.x - h.w / 2 - 9, h.y - h.h / 2 + 4);
  ctx.lineTo(h.x, h.y - h.h / 2 - 30);
  ctx.lineTo(h.x + h.w / 2 + 9, h.y - h.h / 2 + 4);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.22)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(h.x, h.y - h.h / 2 - 30); ctx.lineTo(h.x, h.y - h.h / 2 + 4); ctx.stroke();
  if (h.chimney) {
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(h.x + h.w * 0.24, h.y - h.h / 2 - 24, 11, 20);
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    for (let i = 0; i < 3; i++) {
      const p = ((time * 0.35 + i / 3 + h.x * 0.001) % 1);
      ctx.beginPath();
      ctx.arc(h.x + h.w * 0.24 + 5 + p * 14, h.y - h.h / 2 - 28 - p * 34, 4 + p * 7, 0, 6.29);
      ctx.fill();
    }
  }
  // Door and windows; windows glow after dark.
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(h.x - 8, h.y + h.h / 2 - 26, 16, 26);
  ctx.fillStyle = isNight ? '#ffd166' : '#9fd8ef';
  ctx.fillRect(h.x - h.w / 2 + 9, h.y - 6, 13, 13);
  ctx.fillRect(h.x + h.w / 2 - 22, h.y - 6, 13, 13);
  if (isNight) {
    ctx.fillStyle = 'rgba(255,209,102,.20)';
    ctx.beginPath(); ctx.arc(h.x, h.y, h.w * 0.85, 0, 6.29); ctx.fill();
  }
}

export function drawRock(ctx, r) {
  shadow(ctx, r.x + 6, r.y + 5, 20 * r.s, 7 * r.s);
  ctx.fillStyle = r.snow ? '#cfd8de' : '#8b9499';
  ctx.beginPath();
  ctx.moveTo(r.x - 20 * r.s, r.y + 8 * r.s);
  ctx.lineTo(r.x - 8 * r.s, r.y - 16 * r.s);
  ctx.lineTo(r.x + 10 * r.s, r.y - 20 * r.s);
  ctx.lineTo(r.x + 21 * r.s, r.y + 8 * r.s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = r.snow ? '#ffffff' : '#a7b0b5';
  ctx.beginPath();
  ctx.moveTo(r.x - 8 * r.s, r.y - 16 * r.s);
  ctx.lineTo(r.x + 10 * r.s, r.y - 20 * r.s);
  ctx.lineTo(r.x + 4 * r.s, r.y - 4 * r.s);
  ctx.closePath(); ctx.fill();
}

export function drawCrystal(ctx, c, time) {
  if (c.taken) return;
  const bob = Math.sin(time * 2.2 + c.phase) * 4;
  const glow = 0.5 + Math.sin(time * 3 + c.phase) * 0.22;
  ctx.fillStyle = `rgba(140,230,255,${glow * 0.35})`;
  ctx.beginPath(); ctx.arc(c.x, c.y - 16 + bob, 30, 0, 6.29); ctx.fill();
  shadow(ctx, c.x, c.y + 4, 13, 5);
  ctx.fillStyle = '#7fe7ff';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - 40 + bob);
  ctx.lineTo(c.x + 12, c.y - 14 + bob);
  ctx.lineTo(c.x, c.y + 2 + bob);
  ctx.lineTo(c.x - 12, c.y - 14 + bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e6fbff';
  ctx.beginPath();
  ctx.moveTo(c.x, c.y - 40 + bob);
  ctx.lineTo(c.x + 12, c.y - 14 + bob);
  ctx.lineTo(c.x, c.y - 14 + bob);
  ctx.closePath(); ctx.fill();
}

// The great landmarks, each drawn as itself: windmill, falls, lighthouse,
// ruins, beacon peak, camp and village well.
export function drawLandmark(ctx, id, time, state) {
  if (id === 'windmill') {
    const x = 1180, y = 1500;
    shadow(ctx, x + 16, y + 8, 52, 15);
    ctx.fillStyle = '#e8dcc0';
    ctx.beginPath();
    ctx.moveTo(x - 34, y + 10); ctx.lineTo(x - 20, y - 108);
    ctx.lineTo(x + 20, y - 108); ctx.lineTo(x + 34, y + 10);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b5654d';
    ctx.beginPath(); ctx.moveTo(x - 28, y - 104); ctx.lineTo(x, y - 138); ctx.lineTo(x + 28, y - 104);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b4a2f'; ctx.fillRect(x - 10, y - 34, 20, 44);
    ctx.fillStyle = '#ffd166'; ctx.fillRect(x - 8, y - 84, 16, 16);
    // Four sails, turning in the vale wind.
    ctx.save(); ctx.translate(x, y - 112); ctx.rotate(time * 0.55);
    for (let i = 0; i < 4; i++) {
      ctx.rotate(Math.PI / 2);
      ctx.fillStyle = '#f7f0dc';
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(10, -14); ctx.lineTo(16, -74); ctx.lineTo(2, -78);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a6b45'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, -80); ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = '#5d4326';
    ctx.beginPath(); ctx.arc(x, y - 112, 8, 0, 6.29); ctx.fill();
  }
  if (id === 'falls') {
    const x = 1760, y = 620;
    // Cliff and falling water.
    ctx.fillStyle = '#7d8a90';
    ctx.beginPath();
    ctx.moveTo(x - 120, y - 40); ctx.lineTo(x - 70, y - 150); ctx.lineTo(x + 80, y - 150);
    ctx.lineTo(x + 125, y - 40); ctx.lineTo(x + 60, y + 6); ctx.lineTo(x - 60, y + 6);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#93a3a9';
    ctx.beginPath(); ctx.moveTo(x - 70, y - 150); ctx.lineTo(x + 80, y - 150); ctx.lineTo(x + 40, y - 60); ctx.lineTo(x - 40, y - 60);
    ctx.closePath(); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const fx = x - 44 + i * 22;
      const grad = ctx.createLinearGradient(0, y - 150, 0, y);
      grad.addColorStop(0, 'rgba(190,240,255,.95)');
      grad.addColorStop(1, 'rgba(110,200,240,.75)');
      ctx.fillStyle = grad;
      ctx.fillRect(fx, y - 148, 15, 148);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      const drop = ((time * 260 + i * 47) % 140);
      ctx.fillRect(fx + 3, y - 148 + drop, 4, 22);
    }
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + time * 0.7;
      ctx.beginPath();
      ctx.ellipse(x + Math.cos(a) * 62, y + 4 + Math.sin(a) * 14, 17, 8, 0, 0, 6.29);
      ctx.fill();
    }
  }
  if (id === 'lighthouse') {
    const x = 3080, y = 1960;
    shadow(ctx, x + 18, y + 10, 46, 14);
    for (let i = 0; i < 5; i++) {
      ctx.fillStyle = i % 2 ? '#e63946' : '#f8f7ff';
      const wBot = 34 - i * 3, wTop = 31 - i * 3, top = y - 30 - i * 34;
      ctx.beginPath();
      ctx.moveTo(x - wBot, top + 34); ctx.lineTo(x - wTop, top);
      ctx.lineTo(x + wTop, top); ctx.lineTo(x + wBot, top + 34);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#33415c'; ctx.fillRect(x - 22, y - 216, 44, 16);
    const lit = state.isNight || state.quests.done.includes('lamp');
    ctx.fillStyle = lit ? '#ffe66d' : '#cfe8f5';
    ctx.fillRect(x - 14, y - 200, 28, 24);
    ctx.fillStyle = '#e63946';
    ctx.beginPath(); ctx.moveTo(x - 24, y - 214); ctx.lineTo(x, y - 244); ctx.lineTo(x + 24, y - 214);
    ctx.closePath(); ctx.fill();
    if (lit) {
      const a = time * 0.8;
      const grad = ctx.createRadialGradient(x, y - 188, 6, x, y - 188, 340);
      grad.addColorStop(0, 'rgba(255,230,140,.5)');
      grad.addColorStop(1, 'rgba(255,230,140,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x, y - 188);
      ctx.arc(x, y - 188, 340, a - 0.16, a + 0.16);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#5d4326'; ctx.fillRect(x - 9, y - 30, 18, 40);
  }
  if (id === 'ruins') {
    const x = 2620, y = 980;
    ctx.fillStyle = 'rgba(90,110,120,.35)';
    ctx.beginPath(); ctx.ellipse(x, y + 16, 150, 58, 0, 0, 6.29); ctx.fill();
    const pillars = [[-110, -10, 96], [-58, 22, 60], [0, -26, 128], [58, 18, 74], [112, -6, 44]];
    for (const [dx, dy, h] of pillars) {
      shadow(ctx, x + dx + 8, y + dy + 8, 24, 8);
      ctx.fillStyle = '#cbbfa5';
      ctx.fillRect(x + dx - 15, y + dy - h, 30, h);
      ctx.fillStyle = '#b3a284';
      ctx.fillRect(x + dx - 19, y + dy - h - 10, 38, 12);
      ctx.fillRect(x + dx - 19, y + dy - 8, 38, 10);
      ctx.strokeStyle = 'rgba(90,75,55,.5)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x + dx - 6, y + dy - h); ctx.lineTo(x + dx - 6, y + dy); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(x + dx + 7, y + dy - h); ctx.lineTo(x + dx + 7, y + dy); ctx.stroke();
    }
    // The drowned bell, green with age.
    ctx.fillStyle = '#4f9d8f';
    ctx.beginPath();
    ctx.moveTo(x - 24, y + 30); ctx.quadraticCurveTo(x - 26, y - 8, x, y - 16);
    ctx.quadraticCurveTo(x + 26, y - 8, x + 24, y + 30);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#357266'; ctx.fillRect(x - 27, y + 26, 54, 9);
  }
  if (id === 'peak') {
    const x = 3050, y = 420;
    // The mountain itself, snow-capped, beacon on its crown.
    ctx.fillStyle = '#8fa3ad';
    ctx.beginPath();
    ctx.moveTo(x - 330, y + 190); ctx.lineTo(x, y - 250); ctx.lineTo(x + 340, y + 190);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#7b919d';
    ctx.beginPath();
    ctx.moveTo(x, y - 250); ctx.lineTo(x + 340, y + 190); ctx.lineTo(x + 60, y + 190);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(x - 108, y - 108); ctx.lineTo(x, y - 250); ctx.lineTo(x + 112, y - 104);
    ctx.lineTo(x + 52, y - 128); ctx.lineTo(x + 8, y - 96); ctx.lineTo(x - 44, y - 130);
    ctx.closePath(); ctx.fill();
    // Beacon brazier.
    ctx.fillStyle = '#5d4326'; ctx.fillRect(x - 5, y - 282, 10, 36);
    ctx.fillStyle = '#8d6e63';
    ctx.beginPath(); ctx.moveTo(x - 22, y - 282); ctx.lineTo(x + 22, y - 282); ctx.lineTo(x + 12, y - 262); ctx.lineTo(x - 12, y - 262);
    ctx.closePath(); ctx.fill();
    if (state.quests.finished) {
      const flick = Math.sin(time * 11) * 5;
      ctx.fillStyle = 'rgba(255,170,60,.35)';
      ctx.beginPath(); ctx.arc(x, y - 300, 66 + flick, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#ff9f1c';
      ctx.beginPath();
      ctx.moveTo(x - 16, y - 282); ctx.quadraticCurveTo(x, y - 336 - flick, x + 16, y - 282);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#ffe66d';
      ctx.beginPath();
      ctx.moveTo(x - 8, y - 282); ctx.quadraticCurveTo(x, y - 316 - flick, x + 8, y - 282);
      ctx.closePath(); ctx.fill();
    }
  }
  if (id === 'pinewatch') {
    const x = 760, y = 760;
    // Campfire with logs and a banner pole.
    ctx.fillStyle = '#6b4a2f';
    for (let i = 0; i < 5; i++) {
      ctx.save(); ctx.translate(x, y + 26); ctx.rotate(i * 1.26);
      ctx.fillRect(-4, -26, 8, 30); ctx.restore();
    }
    const flick = Math.sin(time * 9 + 2) * 4;
    ctx.fillStyle = 'rgba(255,160,60,.30)';
    ctx.beginPath(); ctx.arc(x, y + 16, 52 + flick, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ff9f1c';
    ctx.beginPath(); ctx.moveTo(x - 14, y + 28); ctx.quadraticCurveTo(x, y - 22 - flick, x + 14, y + 28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe66d';
    ctx.beginPath(); ctx.moveTo(x - 7, y + 28); ctx.quadraticCurveTo(x, y - 6 - flick, x + 7, y + 28);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x + 66, y + 30); ctx.lineTo(x + 66, y - 78); ctx.stroke();
    ctx.fillStyle = '#2a9d8f';
    ctx.beginPath();
    ctx.moveTo(x + 66, y - 78); ctx.lineTo(x + 116 + Math.sin(time * 3) * 5, y - 64); ctx.lineTo(x + 66, y - 50);
    ctx.closePath(); ctx.fill();
  }
  if (id === 'emberport') {
    const x = 520, y = 1780;
    // Market stalls around the green and the village well.
    const stalls = [[-72, -34, '#e63946'], [66, -40, '#2a9d8f'], [-60, 44, '#f4a261'], [74, 38, '#6a4c93']];
    for (const [dx, dy, col] of stalls) {
      shadow(ctx, x + dx + 6, y + dy + 20, 34, 9);
      ctx.fillStyle = '#a67c52'; ctx.fillRect(x + dx - 30, y + dy - 2, 60, 24);
      ctx.fillStyle = col;
      for (let i = 0; i < 4; i++) {
        if (i % 2) ctx.fillStyle = '#f8f7ff'; else ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(x + dx - 36 + i * 18, y + dy - 4);
        ctx.lineTo(x + dx - 27 + i * 18, y + dy - 26);
        ctx.lineTo(x + dx - 9 + i * 18, y + dy - 26);
        ctx.lineTo(x + dx - 18 + i * 18, y + dy - 4);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x + dx - 20 + i * 13, y + dy + 8, 5, 0, 6.29); ctx.fill(); }
    }
    ctx.fillStyle = '#8b9499';
    ctx.beginPath(); ctx.ellipse(x, y, 30, 17, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#4fa8dc';
    ctx.beginPath(); ctx.ellipse(x, y - 2, 22, 12, 0, 0, 6.29); ctx.fill();
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 30, y); ctx.lineTo(x - 30, y - 48); ctx.moveTo(x + 30, y); ctx.lineTo(x + 30, y - 48); ctx.stroke();
    ctx.fillStyle = '#b5654d';
    ctx.beginPath(); ctx.moveTo(x - 40, y - 46); ctx.lineTo(x, y - 68); ctx.lineTo(x + 40, y - 46);
    ctx.closePath(); ctx.fill();
  }
  if (id === 'moonlake') {
    const x = LAKE.x, y = LAKE.y;
    // A wooden jetty reaching into the water, lantern at its end.
    ctx.fillStyle = '#8a6b45';
    ctx.fillRect(x - 330, y - 13, 190, 26);
    ctx.fillStyle = '#a67c52';
    for (let i = 0; i < 9; i++) ctx.fillRect(x - 326 + i * 21, y - 11, 15, 22);
    ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(x - 152, y - 10); ctx.lineTo(x - 152, y - 58); ctx.stroke();
    ctx.fillStyle = state.isNight ? '#ffe66d' : '#cfe8f5';
    ctx.fillRect(x - 161, y - 76, 18, 20);
    if (state.isNight) {
      ctx.fillStyle = 'rgba(255,230,140,.25)';
      ctx.beginPath(); ctx.arc(x - 152, y - 66, 54, 0, 6.29); ctx.fill();
    }
  }
}

// A little person: cloak, hood, bobbing walk, name tag for villagers.
export function drawPerson(ctx, p, time) {
  const bob = p.moving ? Math.abs(Math.sin(p.walk * 9)) * 4 : Math.sin(time * 2 + p.x * 0.01) * 1.2;
  shadow(ctx, p.x, p.y + 4, 15, 6);
  const swing = p.moving ? Math.sin(p.walk * 9) * 7 : 0;
  ctx.strokeStyle = '#3b2f4a'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(p.x - 4, p.y - 8 - bob); ctx.lineTo(p.x - 4 + swing, p.y + 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(p.x + 4, p.y - 8 - bob); ctx.lineTo(p.x + 4 - swing, p.y + 3); ctx.stroke();
  ctx.fillStyle = p.colour;
  ctx.beginPath();
  ctx.moveTo(p.x - 13, p.y - 6 - bob);
  ctx.quadraticCurveTo(p.x - 15, p.y - 34 - bob, p.x, p.y - 38 - bob);
  ctx.quadraticCurveTo(p.x + 15, p.y - 34 - bob, p.x + 13, p.y - 6 - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.fillRect(p.x - 13, p.y - 14 - bob, 26, 4);
  // Satchel — the courier's badge of office.
  if (p.satchel) {
    ctx.fillStyle = '#a67c52';
    ctx.fillRect(p.x + 8, p.y - 24 - bob, 13, 11);
    ctx.fillStyle = '#f8f7ff';
    ctx.fillRect(p.x + 10, p.y - 27 - bob, 9, 6);
  }
  ctx.fillStyle = '#f2c79b';
  ctx.beginPath(); ctx.arc(p.x, p.y - 44 - bob, 10, 0, 6.29); ctx.fill();
  ctx.fillStyle = p.colour;
  ctx.beginPath(); ctx.arc(p.x, p.y - 47 - bob, 11, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(p.x - 11, p.y - 49 - bob, 22, 4);
  if (p.name) {
    ctx.font = '600 13px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    const w = ctx.measureText(p.name).width + 14;
    ctx.fillStyle = 'rgba(16,24,38,.62)';
    roundRect(ctx, p.x - w / 2, p.y - 82 - bob, w, 20, 9); ctx.fill();
    ctx.fillStyle = '#fff7e0';
    ctx.fillText(p.name, p.x, p.y - 68 - bob);
  }
}

// The sky-skiff: a little hover boat with a sail, bobbing on its cushion
// of air, wake of sparkles when it moves.
export function drawSkiff(ctx, s, time, occupied) {
  const hover = Math.sin(time * 2.6) * 3 - 8;
  shadow(ctx, s.x, s.y + 16, 46, 13);
  ctx.save();
  ctx.translate(s.x, s.y + hover);
  ctx.scale(s.facing >= 0 ? 1 : -1, 1);
  ctx.fillStyle = 'rgba(150,225,255,.35)';
  ctx.beginPath(); ctx.ellipse(0, 18, 48, 11, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#7a4a2b';
  ctx.beginPath();
  ctx.moveTo(-46, -2); ctx.quadraticCurveTo(-40, 16, 0, 18);
  ctx.quadraticCurveTo(42, 16, 52, -8); ctx.lineTo(40, -12);
  ctx.quadraticCurveTo(0, -4, -38, -10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a67c52';
  ctx.beginPath();
  ctx.moveTo(-38, -10); ctx.quadraticCurveTo(0, -2, 40, -12); ctx.lineTo(34, -4);
  ctx.quadraticCurveTo(0, 4, -32, -3);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5d4326'; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.moveTo(-4, -8); ctx.lineTo(-4, -72); ctx.stroke();
  const billow = Math.sin(time * 3.1) * 5 + (s.moving ? 9 : 0);
  ctx.fillStyle = '#f4f1de';
  ctx.beginPath();
  ctx.moveTo(-2, -70);
  ctx.quadraticCurveTo(30 + billow, -46, 34 + billow, -16);
  ctx.lineTo(-2, -14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath();
  ctx.moveTo(-2, -70); ctx.quadraticCurveTo(16 + billow * 0.5, -58, 24 + billow * 0.7, -44);
  ctx.lineTo(-2, -42); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(44, -14, 6, 0, 6.29); ctx.fill();
  ctx.restore();
  if (occupied) return;
  ctx.font = '700 14px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(16,24,38,.66)';
  roundRect(ctx, s.x - 74, s.y - 118 + hover, 148, 24, 11); ctx.fill();
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('SKY-SKIFF · press E', s.x, s.y - 102 + hover);
}

export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// ---- the frame -------------------------------------------------------------
export function drawWorld(ctx, state) {
  const { world, terrain, player, skiff, time } = state;
  const camX = clamp(player.x - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const camY = clamp(player.y - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  state.camX = camX; state.camY = camY;

  ctx.drawImage(terrain, camX, camY, VIEW_W, VIEW_H, 0, 0, VIEW_W, VIEW_H);

  // Animated water sparkle over river and lake.
  ctx.fillStyle = 'rgba(255,255,255,.5)';
  for (let i = 0; i < 46; i++) {
    const a = (i * 2.39996) % 6.28;
    const r = ((i * 137) % 300) / 300;
    const wx = LAKE.x + Math.cos(a) * LAKE.rx * r;
    const wy = LAKE.y + Math.sin(a) * LAKE.ry * r;
    const tw = Math.sin(time * 2.4 + i * 1.7);
    if (tw > 0.35) ctx.fillRect(wx - camX - 7, wy - camY, 14 * tw, 2.4);
  }

  // Route ribbon to the current task: dashed gold line + pulsing beacon.
  const target = state.quests.targetPoint();
  if (target && state.mode === 'play') {
    ctx.save();
    ctx.translate(-camX, -camY);
    ctx.strokeStyle = 'rgba(255,209,102,.85)';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 14]);
    ctx.lineDashOffset = -time * 46;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.quadraticCurveTo((player.x + target.x) / 2, Math.min(player.y, target.y) - 130, target.x, target.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const pulse = 26 + Math.sin(time * 4) * 7;
    ctx.strokeStyle = 'rgba(255,209,102,.9)'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(target.x, target.y, pulse, 0, 6.29); ctx.stroke();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath();
    ctx.moveTo(target.x, target.y - 86 - Math.sin(time * 3.4) * 7);
    ctx.lineTo(target.x + 15, target.y - 58 - Math.sin(time * 3.4) * 7);
    ctx.lineTo(target.x - 15, target.y - 58 - Math.sin(time * 3.4) * 7);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  // Depth-sorted living things inside the camera window.
  const drawables = [];
  const inView = (x, y, pad = 160) =>
    x > camX - pad && x < camX + VIEW_W + pad && y > camY - pad && y < camY + VIEW_H + pad;
  for (const t of world.trees) if (inView(t.x, t.y)) drawables.push({ y: t.y, draw: () => drawTree(ctx, t, time) });
  for (const h of world.houses) if (inView(h.x, h.y)) drawables.push({ y: h.y + h.h / 2, draw: () => drawHouse(ctx, h, time, state.isNight) });
  for (const r of world.rocks) if (inView(r.x, r.y)) drawables.push({ y: r.y, draw: () => drawRock(ctx, r) });
  for (const c of world.crystals) if (inView(c.x, c.y)) drawables.push({ y: c.y, draw: () => drawCrystal(ctx, c, time) });
  for (const l of LANDMARKS) {
    if (inView(l.x, l.y, 460)) {
      const baseY = l.id === 'peak' ? l.y + 190 : l.y + 12;
      drawables.push({ y: baseY, draw: () => drawLandmark(ctx, l.id, time, state) });
    }
  }
  for (const v of world.villagers) if (inView(v.x, v.y)) drawables.push({ y: v.y, draw: () => drawPerson(ctx, v, time) });
  if (inView(skiff.x, skiff.y)) {
    drawables.push({ y: skiff.y + 8, draw: () => drawSkiff(ctx, skiff, time, player.riding) });
  }
  drawables.push({
    y: player.y + (player.riding ? 14 : 0),
    draw: () => {
      if (player.riding) {
        const seated = { ...player, x: skiff.x - 14 * (skiff.facing >= 0 ? 1 : -1), y: skiff.y - 6, moving: false };
        drawPerson(ctx, seated, time);
      } else {
        drawPerson(ctx, player, time);
      }
    },
  });
  drawables.sort((a, b) => a.y - b.y);
  ctx.save();
  ctx.translate(-camX, -camY);
  for (const d of drawables) d.draw();
  // Sparkle trail behind a moving skiff, footstep puffs on foot.
  for (const p of state.particles) {
    ctx.fillStyle = p.colour;
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1) * 0.8;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, 6.29); ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();

  // Drifting cloud shadows and birds give the sky a presence.
  ctx.fillStyle = 'rgba(30,50,80,.13)';
  for (const cloud of state.clouds) {
    const cx = ((cloud.x + time * cloud.speed) % (WORLD_W + 700)) - 350 - camX;
    const cy = cloud.y - camY;
    if (cx < -320 || cx > VIEW_W + 320 || cy < -160 || cy > VIEW_H + 160) continue;
    for (const [dx, dy, r] of cloud.blobs) {
      ctx.beginPath(); ctx.ellipse(cx + dx, cy + dy, r, r * 0.42, 0, 0, 6.29); ctx.fill();
    }
  }
  ctx.strokeStyle = 'rgba(30,40,60,.75)'; ctx.lineWidth = 2.4; ctx.lineCap = 'round';
  for (const bird of state.birds) {
    const bx = ((bird.x + time * bird.speed) % (WORLD_W + 400)) - 200 - camX;
    const by = bird.y + Math.sin(time * 1.7 + bird.phase) * 16 - camY;
    if (bx < -60 || bx > VIEW_W + 60 || by < -40 || by > VIEW_H + 40) continue;
    const flap = Math.sin(time * 9 + bird.phase) * 6;
    ctx.beginPath();
    ctx.moveTo(bx - 11, by - flap); ctx.quadraticCurveTo(bx - 4, by + 3, bx, by);
    ctx.quadraticCurveTo(bx + 4, by + 3, bx + 11, by - flap);
    ctx.stroke();
  }

  // Day cycle tint: dawn gold, noon clear, dusk rose, night indigo.
  const t = state.dayT; // 0..1, 0.3 = morning
  let tint = null;
  if (t > 0.62 && t < 0.78) tint = `rgba(255,140,80,${(0.78 - t) * 0.9})`;
  else if (t >= 0.78 || t < 0.16) tint = 'rgba(18,24,66,.42)';
  else if (t >= 0.16 && t < 0.3) tint = `rgba(255,190,110,${(0.3 - t) * 0.8})`;
  if (tint) { ctx.fillStyle = tint; ctx.fillRect(0, 0, VIEW_W, VIEW_H); }
  if (state.isNight) {
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 90; i++) {
      const sx = (i * 173) % VIEW_W, sy = (i * 97) % 300;
      if (Math.sin(time * 2 + i) > 0.2) ctx.fillRect(sx, sy, 2, 2);
    }
    // A warm lantern glow around the traveller.
    const grad = ctx.createRadialGradient(player.x - camX, player.y - camY, 20, player.x - camX, player.y - camY, 230);
    grad.addColorStop(0, 'rgba(255,200,110,.34)');
    grad.addColorStop(1, 'rgba(255,200,110,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }
}

// ---- HUD, minimap, big map, screens ---------------------------------------
function panel(ctx, x, y, w, h, alpha = 0.78) {
  ctx.fillStyle = `rgba(13,22,38,${alpha})`;
  roundRect(ctx, x, y, w, h, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,233,168,.45)'; ctx.lineWidth = 2;
  roundRect(ctx, x, y, w, h, 14); ctx.stroke();
}

export function drawMinimap(ctx, state, x, y, w, h, big = false) {
  const sx = w / WORLD_W, sy = h / WORLD_H;
  panel(ctx, x - 8, y - 8, w + 16, h + 16, big ? 0.92 : 0.8);
  ctx.save();
  roundRect(ctx, x, y, w, h, 8); ctx.clip();
  ctx.fillStyle = '#5da849'; ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#4e9440';
  ctx.beginPath(); ctx.ellipse(x + 760 * sx, y + 700 * sy, 300 * sx, 260 * sy, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e8eef4';
  ctx.beginPath(); ctx.ellipse(x + 3120 * sx, y + 360 * sy, 270 * sx, 230 * sy, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#4fa8dc'; ctx.lineWidth = big ? 13 : 6; ctx.lineCap = 'round';
  ctx.beginPath();
  RIVER.forEach(([rx, ry], i) => i ? ctx.lineTo(x + rx * sx, y + ry * sy) : ctx.moveTo(x + rx * sx, y + ry * sy));
  ctx.stroke();
  ctx.fillStyle = '#4fa8dc';
  ctx.beginPath(); ctx.ellipse(x + LAKE.x * sx, y + LAKE.y * sy, LAKE.rx * sx, LAKE.ry * sy, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#e6c98a'; ctx.lineWidth = big ? 7 : 3.4;
  for (const road of ROADS) {
    ctx.beginPath();
    road.forEach(([rx, ry], i) => i ? ctx.lineTo(x + rx * sx, y + ry * sy) : ctx.moveTo(x + rx * sx, y + ry * sy));
    ctx.stroke();
  }
  // The quest route, dashed gold from traveller to task.
  const target = state.quests.targetPoint();
  if (target) {
    ctx.strokeStyle = '#ffd166'; ctx.lineWidth = big ? 5 : 3;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -state.time * 30;
    ctx.beginPath();
    ctx.moveTo(x + state.player.x * sx, y + state.player.y * sy);
    ctx.quadraticCurveTo(
      x + (state.player.x + target.x) / 2 * sx,
      y + (Math.min(state.player.y, target.y) - 130) * sy,
      x + target.x * sx, y + target.y * sy);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  for (const l of LANDMARKS) {
    const lx = x + l.x * sx, ly = y + l.y * sy;
    ctx.fillStyle = l.colour;
    ctx.beginPath(); ctx.arc(lx, ly, big ? 9 : 5, 0, 6.29); ctx.fill();
    ctx.strokeStyle = 'rgba(13,22,38,.8)'; ctx.lineWidth = 2; ctx.stroke();
    if (big) {
      ctx.font = '700 17px "Trebuchet MS", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(13,22,38,.75)';
      const tw = ctx.measureText(l.name).width + 14;
      roundRect(ctx, lx - tw / 2, ly + 12, tw, 24, 8); ctx.fill();
      ctx.fillStyle = '#fff7e0';
      ctx.fillText(l.name, lx, ly + 29);
    }
  }
  for (const c of state.world.crystals) {
    if (c.taken) continue;
    ctx.fillStyle = '#8fe3ff';
    const cx = x + c.x * sx, cy = y + c.y * sy;
    ctx.beginPath();
    ctx.moveTo(cx, cy - (big ? 8 : 5)); ctx.lineTo(cx + (big ? 6 : 4), cy);
    ctx.lineTo(cx, cy + (big ? 8 : 5)); ctx.lineTo(cx - (big ? 6 : 4), cy);
    ctx.closePath(); ctx.fill();
  }
  // The traveller: a white-ringed arrow of intent.
  const px = x + state.player.x * sx, py = y + state.player.y * sy;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(px, py, big ? 10 : 6.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#e63946';
  ctx.beginPath(); ctx.arc(px, py, big ? 6 : 4, 0, 6.29); ctx.fill();
  ctx.restore();
  if (!big) {
    ctx.font = '700 12px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffe9a8';
    ctx.fillText('MAP · M', x + 2, y - 14);
  }
}

export function drawHud(ctx, state) {
  const { player, quests, time } = state;
  // Task card, top-left.
  panel(ctx, 18, 18, 452, 118);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd166';
  ctx.font = '800 15px "Trebuchet MS", sans-serif';
  const q = quests.current;
  ctx.fillText(q ? `TASK ${quests.index + 1} OF 5 · ${q.title.toUpperCase()}` : 'ALL TASKS COMPLETE', 38, 46);
  ctx.fillStyle = '#fff7e0';
  ctx.font = '600 18px "Trebuchet MS", sans-serif';
  wrapText(ctx, quests.progressText(), 38, 74, 414, 23, 2);
  const target = quests.targetPoint();
  if (target) {
    const metres = Math.round(dist(player.x, player.y, target.x, target.y) / 4);
    ctx.fillStyle = '#8fe3ff';
    ctx.font = '700 16px "Trebuchet MS", sans-serif';
    ctx.fillText(`➤ ${target.name} · ${metres} m`, 38, 122);
  }
  // Purse, crystals, clock, top-centre-right.
  panel(ctx, 486, 18, 330, 56);
  const crystalsHeld = state.world.crystals.filter((c) => c.taken).length;
  ctx.font = '800 19px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffd166';
  ctx.fillText(`◉ ${quests.gold} gold`, 508, 54);
  ctx.fillStyle = '#8fe3ff';
  ctx.fillText(`◆ ${crystalsHeld}/9`, 650, 54);
  ctx.fillStyle = '#fff7e0';
  const hour = Math.floor(state.dayT * 24);
  const minute = Math.floor((state.dayT * 24 - hour) * 60);
  ctx.fillText(`${state.isNight ? '☾' : '☀'} ${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`, 732, 54);
  // Mode ribbon, bottom-left: on foot or skimming.
  panel(ctx, 18, VIEW_H - 66, 392, 48);
  ctx.font = '700 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText(player.riding
    ? '⛵ Riding the sky-skiff — E to step off'
    : '🥾 On foot — WASD move · Shift run · E ride', 38, VIEW_H - 36);
  // Nearest landmark name, bottom-right above the minimap.
  drawMinimap(ctx, state, VIEW_W - 262, VIEW_H - 196, 244, 163);
  const near = LANDMARKS
    .map((l) => ({ l, d: dist(player.x, player.y, l.x, l.y) }))
    .sort((a, b) => a.d - b.d)[0];
  ctx.font = '800 20px "Trebuchet MS", sans-serif';
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(13,22,38,.55)';
  const label = near.d < 420 ? near.l.name : 'The Wilds of Driftvale';
  const tw = ctx.measureText(label).width + 28;
  roundRect(ctx, VIEW_W - 18 - tw, 18, tw, 40, 12); ctx.fill();
  ctx.fillStyle = '#fff7e0';
  ctx.fillText(label, VIEW_W - 32, 46);
  ctx.textAlign = 'left';
  // Task-complete banner.
  if (quests.banner && time < quests.banner.until) {
    const remain = quests.banner.until - time;
    ctx.globalAlpha = clamp(remain, 0, 1);
    panel(ctx, VIEW_W / 2 - 330, 96, 660, 62, 0.88);
    ctx.font = '900 27px "Trebuchet MS", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd166';
    ctx.fillText(quests.banner.text, VIEW_W / 2, 137);
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
  }
  // Off-screen task arrow at the screen edge.
  if (target && state.mode === 'play') {
    const tx = target.x - state.camX, ty = target.y - state.camY;
    if (tx < 40 || tx > VIEW_W - 40 || ty < 40 || ty > VIEW_H - 40) {
      const cx = VIEW_W / 2, cy = VIEW_H / 2;
      const a = Math.atan2(ty - cy, tx - cx);
      const ex = clamp(tx, 56, VIEW_W - 56), ey = clamp(ty, 120, VIEW_H - 90);
      ctx.save(); ctx.translate(ex, ey); ctx.rotate(a);
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(-12, -14); ctx.lineTo(-6, 0); ctx.lineTo(-12, 14);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    }
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(' ');
  let line = '', lines = 0;
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++;
      if (lines >= maxLines) return;
      line = word;
    } else line = trial;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawBigMap(ctx, state) {
  ctx.fillStyle = 'rgba(10,16,30,.72)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffe9a8';
  ctx.font = '900 40px "Trebuchet MS", sans-serif';
  ctx.fillText('THE VALE OF DRIFTVALE', VIEW_W / 2, 62);
  ctx.font = '600 18px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe3ff';
  const q = state.quests.current;
  ctx.fillText(q ? `Task: ${q.title} — follow the gold route` : 'Every task done — roam free', VIEW_W / 2, 92);
  drawMinimap(ctx, state, 150, 116, 980, 533, true);
  ctx.font = '700 17px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#9fb4d8';
  ctx.fillText('M or Esc to close · ◆ star-crystal · ● landmark · you are the red dot', VIEW_W / 2, 692);
  ctx.textAlign = 'left';
}

export function drawTitle(ctx, state) {
  // A soft vignette so the living vale shows behind the title.
  const grad = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, 240, VIEW_W / 2, VIEW_H / 2, 820);
  grad.addColorStop(0, 'rgba(10,18,34,.18)');
  grad.addColorStop(1, 'rgba(10,18,34,.66)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.textAlign = 'center';
  ctx.font = '900 88px Georgia, "Times New Roman", serif';
  ctx.fillStyle = 'rgba(10,18,34,.55)';
  ctx.fillText('DRIFTVALE', VIEW_W / 2 + 4, 206);
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('DRIFTVALE', VIEW_W / 2, 200);
  ctx.font = 'italic 600 24px Georgia, serif';
  ctx.fillStyle = '#eaf6ff';
  ctx.fillText('a tiny open world of rivers, roads and one very patient sky-skiff', VIEW_W / 2, 238);
  panel(ctx, VIEW_W / 2 - 330, 262, 660, 240, 0.82);
  ctx.font = '700 20px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#fff7e0';
  const lines = [
    'You are the vale\u2019s courier. Five tasks will take you',
    'from Emberport Village to the beacon on Sunspire Peak —',
    'on foot, over bridges, and skimming Moonlake by sky-skiff.',
    '',
    'WASD / arrows — walk        Shift — run',
    'E — ride the sky-skiff      M — map of the vale',
    'Click — walk there          ◆ gather star-crystals',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 304 + i * 29));
  const pulse = 1 + Math.sin(state.time * 3.4) * 0.035;
  ctx.save();
  ctx.translate(VIEW_W / 2, 586); ctx.scale(pulse, pulse);
  ctx.fillStyle = '#e63946';
  roundRect(ctx, -170, -34, 340, 68, 34); ctx.fill();
  ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
  roundRect(ctx, -170, -34, 340, 68, 34); ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 30px "Trebuchet MS", sans-serif';
  ctx.fillText('▶  BEGIN THE ROUTE', 0, 11);
  ctx.restore();
  ctx.font = '600 16px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#cfe3ff';
  ctx.fillText('Enter or click to start · sound on for the vale melody', VIEW_W / 2, 668);
  ctx.textAlign = 'left';
}

export function drawEnding(ctx, state) {
  ctx.fillStyle = 'rgba(10,16,30,.45)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, VIEW_W / 2 - 360, 150, 720, 400, 0.9);
  ctx.textAlign = 'center';
  ctx.font = '900 54px Georgia, serif';
  ctx.fillStyle = '#ffe9a8';
  ctx.fillText('THE BEACON BURNS', VIEW_W / 2, 238);
  ctx.font = '600 21px "Trebuchet MS", sans-serif';
  ctx.fillStyle = '#fff7e0';
  const crystalsHeld = state.world.crystals.filter((c) => c.taken).length;
  const lines = [
    'From Emberport\u2019s market green to Sunspire\u2019s crown,',
    'every road in the vale knows your footsteps now.',
    '',
    `Gold earned: ${state.quests.gold}      Star-crystals: ${crystalsHeld} of 9`,
    `Time on the route: ${Math.floor(state.playSeconds / 60)}m ${String(Math.floor(state.playSeconds % 60)).padStart(2, '0')}s`,
    '',
    'Press R to walk the route again, or keep roaming —',
    'the skiff is yours, and the vale is wide.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 292 + i * 32));
  ctx.textAlign = 'left';
}
