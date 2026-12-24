// main.js — DRIFTVALE's controller: input, movement with weight, the
// sky-skiff, villagers, day cycle, quest arrivals and the frame loop.
// The world data lives in world.js, the painting in render.js, the
// courier's route in quests.js and the music in audio.js.

import { buildWorld, walkable, roadDistance, LANDMARKS, WORLD_W, WORLD_H } from './world.js';
import { QuestLog } from './quests.js';
import { ValeAudio } from './audio.js';
import { paintTerrain, drawWorld, drawHud, drawBigMap, drawTitle, drawEnding, VIEW_W, VIEW_H } from './render.js';
import { Rng, clamp, dist } from './random.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const audio = new ValeAudio();

const START = { x: 560, y: 1810 };
const SKIFF_HOME = { x: 1960, y: 1400 }; // moored on Moonlake's west shore

function freshState() {
  const world = buildWorld();
  const rng = new Rng(777);
  return {
    world,
    terrain: paintTerrain(world),
    quests: new QuestLog(),
    mode: 'title',           // title | play | map | ending
    time: 0,
    playSeconds: 0,
    dayT: 0.34,              // morning in the vale
    isNight: false,
    camX: 0, camY: 0,
    player: {
      x: START.x, y: START.y, vx: 0, vy: 0, facing: 1,
      moving: false, walk: 0, riding: false,
      colour: '#e63946', satchel: true, name: null,
    },
    skiff: { x: SKIFF_HOME.x, y: SKIFF_HOME.y, vx: 0, vy: 0, facing: 1, moving: false },
    particles: [],
    clouds: Array.from({ length: 14 }, () => ({
      x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H),
      speed: rng.range(9, 22),
      blobs: Array.from({ length: 5 }, () => [rng.range(-110, 110), rng.range(-26, 26), rng.range(52, 118)]),
    })),
    birds: Array.from({ length: 9 }, () => ({
      x: rng.range(0, WORLD_W), y: rng.range(120, WORLD_H - 200),
      speed: rng.range(46, 78), phase: rng.range(0, 6.28),
    })),
    clickTarget: null,
    arrivedAt: new Set(),
    stepTimer: 0,
  };
}

let state = freshState();
const keys = new Set();

// ---- input ----------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  audio.wake();
  const key = e.key.toLowerCase();
  if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) e.preventDefault();
  if (key === 'enter' && state.mode === 'title') startGame();
  else if (key === 'm' && (state.mode === 'play' || state.mode === 'map')) {
    state.mode = state.mode === 'map' ? 'play' : 'map';
    audio.uiClick();
  } else if (key === 'escape' && state.mode === 'map') state.mode = 'play';
  else if (key === 'e' && state.mode === 'play') toggleSkiff();
  else if (key === 'r' && (state.mode === 'ending' || state.mode === 'play')) restart();
  else if (key === 'n') audio.toggleMute();
  keys.add(key);
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

canvas.addEventListener('pointerdown', (e) => {
  audio.wake();
  const rect = canvas.getBoundingClientRect();
  const mx = (e.clientX - rect.left) * (VIEW_W / rect.width);
  const my = (e.clientY - rect.top) * (VIEW_H / rect.height);
  if (state.mode === 'title') { startGame(); return; }
  if (state.mode === 'map') { state.mode = 'play'; return; }
  if (state.mode !== 'play') return;
  // Click-to-walk: set a destination in world space; WASD overrides it.
  state.clickTarget = { x: mx + state.camX, y: my + state.camY };
});

function startGame() {
  state.mode = 'play';
  audio.uiClick();
  audio.questDone();
}
function restart() {
  const keepMode = 'play';
  state = freshState();
  state.mode = keepMode;
  audio.uiClick();
}

// Step aboard the sky-skiff when near it; step off onto the shore.
function toggleSkiff() {
  const { player, skiff } = state;
  if (player.riding) {
    // Find dry land beside the hull to step onto.
    for (const [dx, dy] of [[0, 64], [0, -64], [70, 0], [-70, 0], [52, 52], [-52, 52]]) {
      const x = skiff.x + dx, y = skiff.y + dy;
      if (walkable(state.world, x, y, false)) {
        player.x = x; player.y = y;
        player.riding = false;
        player.vx = player.vy = 0;
        audio.dismount();
        return;
      }
    }
    audio.bump(); // open water all around — sail to a shore first
    return;
  }
  if (dist(player.x, player.y, skiff.x, skiff.y) < 120) {
    player.riding = true;
    player.x = skiff.x; player.y = skiff.y;
    audio.mount();
    burst(skiff.x, skiff.y, '#8fe3ff', 16);
  }
}

function burst(x, y, colour, n) {
  const rng = new Rng((x * 31 + y * 17 + state.time * 1000) | 0);
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, 6.28), sp = rng.range(24, 110);
    state.particles.push({
      x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 34,
      life: rng.range(0.5, 1.1), maxLife: 1.1, size: rng.range(2.4, 5), colour,
    });
  }
}

// ---- simulation -------------------------------------------------------------
function inputVector() {
  let dx = 0, dy = 0;
  if (keys.has('a') || keys.has('arrowleft')) dx -= 1;
  if (keys.has('d') || keys.has('arrowright')) dx += 1;
  if (keys.has('w') || keys.has('arrowup')) dy -= 1;
  if (keys.has('s') || keys.has('arrowdown')) dy += 1;
  if (dx || dy) state.clickTarget = null;
  if (!dx && !dy && state.clickTarget) {
    const p = state.player.riding ? state.skiff : state.player;
    const d = dist(p.x, p.y, state.clickTarget.x, state.clickTarget.y);
    if (d < 16) state.clickTarget = null;
    else { dx = (state.clickTarget.x - p.x) / d; dy = (state.clickTarget.y - p.y) / d; }
  }
  const len = Math.hypot(dx, dy);
  return len ? { x: dx / len, y: dy / len } : { x: 0, y: 0 };
}

function moveTraveller(dt) {
  const { player, skiff, world } = state;
  const input = inputVector();
  const running = keys.has('shift');
  if (player.riding) {
    // The skiff glides: strong thrust, gentle drag, crosses anything low.
    const thrust = 560;
    skiff.vx += input.x * thrust * dt;
    skiff.vy += input.y * thrust * dt;
    const drag = Math.exp(-1.15 * dt);
    skiff.vx *= drag; skiff.vy *= drag;
    const speed = Math.hypot(skiff.vx, skiff.vy);
    const cap = 430;
    if (speed > cap) { skiff.vx *= cap / speed; skiff.vy *= cap / speed; }
    tryMove(skiff, skiff.vx * dt, skiff.vy * dt, true);
    skiff.moving = speed > 24;
    if (Math.abs(skiff.vx) > 18) skiff.facing = Math.sign(skiff.vx);
    player.x = skiff.x; player.y = skiff.y;
    player.moving = false;
    if (skiff.moving && Math.random() < 0.75) {
      state.particles.push({
        x: skiff.x - skiff.vx * 0.09, y: skiff.y + 14 - skiff.vy * 0.09,
        vx: -skiff.vx * 0.12, vy: 12, life: 0.8, maxLife: 0.8,
        size: 3.6, colour: '#bdefff',
      });
    }
    return;
  }
  // On foot: roads are quick, meadow slower, running quicker still.
  const onRoad = roadDistance(player.x, player.y) < 26;
  const topSpeed = (onRoad ? 268 : 218) * (running ? 1.45 : 1);
  const accel = 1500;
  player.vx += input.x * accel * dt;
  player.vy += input.y * accel * dt;
  const drag = Math.exp(-7.5 * dt);
  player.vx *= drag; player.vy *= drag;
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > topSpeed) { player.vx *= topSpeed / speed; player.vy *= topSpeed / speed; }
  const beforeX = player.x, beforeY = player.y;
  tryMove(player, player.vx * dt, player.vy * dt, false);
  player.moving = dist(beforeX, beforeY, player.x, player.y) > 0.4;
  if (player.moving) {
    player.walk += dt * (running ? 1.5 : 1);
    if (Math.abs(player.vx) > 14) player.facing = Math.sign(player.vx);
    state.stepTimer -= dt;
    if (state.stepTimer <= 0) {
      state.stepTimer = running ? 0.24 : 0.34;
      audio.step(onRoad);
      state.particles.push({
        x: player.x, y: player.y + 3, vx: 0, vy: -8,
        life: 0.45, maxLife: 0.45, size: 3, colour: onRoad ? '#e6c98a' : '#a8dd8a',
      });
    }
  }
}

// Axis-separated movement so the traveller slides along shores and walls.
function tryMove(body, dx, dy, bySkiff) {
  if (walkable(state.world, body.x + dx, body.y, bySkiff)) body.x += dx;
  else body.vx = 0;
  if (walkable(state.world, body.x, body.y + dy, bySkiff)) body.y += dy;
  else body.vy = 0;
  body.x = clamp(body.x, 36, WORLD_W - 36);
  body.y = clamp(body.y, 36, WORLD_H - 36);
}

function updateVillagers(dt) {
  for (const v of state.world.villagers) {
    v.wait -= dt;
    const d = dist(v.x, v.y, v.tx, v.ty);
    if (d < 8) {
      v.moving = false;
      if (v.wait <= 0) {
        v.tx = v.home[0] + (Math.sin(state.time * 0.37 + v.home[0]) * 90);
        v.ty = v.home[1] + (Math.cos(state.time * 0.29 + v.home[1]) * 60);
        v.wait = 2.5;
      }
    } else {
      v.moving = true;
      v.walk += dt;
      v.x += ((v.tx - v.x) / d) * 52 * dt;
      v.y += ((v.ty - v.y) / d) * 52 * dt;
    }
  }
}

function checkArrivals() {
  const { player, quests } = state;
  for (const l of LANDMARKS) {
    const near = dist(player.x, player.y, l.x, l.y) < 120;
    if (near && !state.arrivedAt.has(l.id)) {
      state.arrivedAt.add(l.id);
      const result = quests.report({ type: 'arrive', id: l.id }, state.time);
      if (result === 'quest') {
        audio.questDone();
        burst(player.x, player.y - 30, '#ffd166', 30);
        if (quests.finished) {
          audio.fanfare();
          setTimeout(() => { if (state.mode === 'play') state.mode = 'ending'; }, 2600);
        }
      }
    } else if (!near) {
      state.arrivedAt.delete(l.id);
    }
  }
  for (const c of state.world.crystals) {
    if (!c.taken && dist(player.x, player.y, c.x, c.y) < 52) {
      c.taken = true;
      const result = quests.report({ type: 'crystal' }, state.time);
      audio.pickup();
      burst(c.x, c.y - 18, '#8fe3ff', 20);
      if (result === 'quest') {
        audio.questDone();
        burst(player.x, player.y - 30, '#ffd166', 30);
      }
    }
  }
}

function update(dt) {
  state.time += dt;
  if (state.mode === 'play' || state.mode === 'ending') {
    state.playSeconds += dt;
    state.dayT = (state.dayT + dt / 300) % 1; // a vale day lasts five minutes
  }
  state.isNight = state.dayT > 0.8 || state.dayT < 0.14;
  if (state.mode === 'play') {
    moveTraveller(dt);
    checkArrivals();
  }
  updateVillagers(dt);
  for (const p of state.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 60 * dt;
  }
  state.particles = state.particles.filter((p) => p.life > 0);
  audio.update(dt, state.isNight);
}

function frame(now) {
  const dt = Math.min(0.05, (now - (frame.last || now)) / 1000);
  frame.last = now;
  update(dt);
  drawWorld(ctx, state);
  if (state.mode === 'title') {
    drawHud(ctx, state);
    drawTitle(ctx, state);
  } else if (state.mode === 'map') {
    drawBigMap(ctx, state);
  } else if (state.mode === 'ending') {
    drawHud(ctx, state);
    drawEnding(ctx, state);
  } else {
    drawHud(ctx, state);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// ---- screenshot staging ------------------------------------------------------
// ?shot=1..4 places the traveller in a real moment of the game (the same
// code paths a player reaches) so the maker's screenshots are honest
// renders: 1 exploring Emberport, 2 the vale map mid-route, 3 skimming
// Moonlake by sky-skiff, 4 the title over the living village.
const shot = new URLSearchParams(location.search).get('shot');
if (shot) {
  const stage = (x, y, mode, questIndex, dayT, riding = false) => {
    state.player.x = x; state.player.y = y;
    state.mode = mode;
    state.quests.index = questIndex;
    state.dayT = dayT;
    state.time = 14.5;
    if (riding) {
      state.skiff.x = x; state.skiff.y = y;
      state.skiff.facing = 1; state.skiff.moving = true;
      state.player.riding = true;
    }
    // A few sparkles in the air, as if mid-journey.
    burst(x, y - 24, '#ffd166', 10);
  };
  if (shot === '1') stage(880, 1650, 'play', 0, 0.36);
  if (shot === '2') { stage(1500, 1290, 'map', 1, 0.4); state.quests.collected = 1; }
  if (shot === '3') { stage(2180, 1390, 'play', 2, 0.7, true); }
  if (shot === '4') stage(560, 1810, 'title', 0, 0.38);
}

// A small handle for the maker's headless play-tests.
window.__driftvale = {
  get state() { return state; },
  startGame, toggleSkiff, restart,
  teleport(x, y) { state.player.x = x; state.player.y = y; },
};
