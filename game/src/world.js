// world.js — the vale itself: geography, landmarks, roads, the river,
// and every seeded tree, house and crystal the renderer draws.

import { Rng, makeNoise, clamp, dist } from './random.js';

export const WORLD_W = 3600;
export const WORLD_H = 2400;

// Named places. The map, the quest route and the HUD all read this list,
// so a landmark is named the same everywhere it appears.
export const LANDMARKS = [
  { id: 'emberport', name: 'Emberport Village', x: 520,  y: 1780, icon: '⌂', colour: '#ffb454' },
  { id: 'windmill',  name: 'Tallow Windmill',   x: 1180, y: 1500, icon: '✦', colour: '#ffe9a8' },
  { id: 'pinewatch', name: 'Pinewatch Camp',    x: 760,  y: 760,  icon: '▲', colour: '#7fe0a8' },
  { id: 'falls',     name: 'Crystal Falls',     x: 1760, y: 620,  icon: '◆', colour: '#8fe3ff' },
  { id: 'moonlake',  name: 'Moonlake',          x: 2150, y: 1420, icon: '●', colour: '#6fc3ff' },
  { id: 'lighthouse',name: 'Gullspire Light',   x: 3080, y: 1960, icon: '☀', colour: '#ffd166' },
  { id: 'ruins',     name: 'Sunken Ruins',      x: 2620, y: 980,  icon: '♜', colour: '#d8b4fe' },
  { id: 'peak',      name: 'Sunspire Peak',     x: 3050, y: 420,  icon: '⛰', colour: '#ffffff' },
];
export const landmark = (id) => LANDMARKS.find((l) => l.id === id);

// Roads join the landmarks in one readable route network. Each road is a
// polyline; the renderer strokes it, the map draws it, and walking on it
// is faster than wading through meadow.
export const ROADS = [
  [[520, 1780], [820, 1660], [1180, 1500], [1500, 1380], [1850, 1420]],
  [[520, 1780], [600, 1300], [700, 1000], [760, 760], [1150, 660], [1760, 620]],
  [[1180, 1500], [1400, 1100], [1600, 800], [1760, 620]],
  // North shore of Moonlake, on to the ruins and the pilgrim climb.
  [[1850, 1420], [1930, 1160], [2220, 1060], [2480, 1040], [2620, 980], [2900, 700], [3050, 420]],
  // South shore of Moonlake, down to Gullspire Light.
  [[1850, 1420], [1980, 1640], [2340, 1740], [2740, 1860], [3080, 1960]],
  [[1760, 620], [2200, 560], [2620, 700], [2620, 980]],
];

// The river falls from Crystal Falls, bends through the vale and spreads
// into Moonlake before running south to the sea by Gullspire Light.
export const RIVER = [
  [1760, 470], [1820, 700], [1700, 950], [1850, 1200], [2050, 1360],
  [2150, 1420], [2280, 1650], [2620, 1850], [2980, 2020], [3300, 2180],
];
export const LAKE = { x: 2150, y: 1420, rx: 330, ry: 215 };

// Bridges where roads cross the river: on foot you cross here, or not at all.
export const BRIDGES = [
  { x: 1850, y: 1420, angle: 0.12 },
  { x: 1760, y: 700, angle: 1.35 },
];

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return dist(px, py, ax + dx * t, ay + dy * t);
}
function distToPolyline(px, py, line) {
  let best = Infinity;
  for (let i = 0; i < line.length - 1; i++) {
    best = Math.min(best, distToSegment(px, py, line[i][0], line[i][1], line[i + 1][0], line[i + 1][1]));
  }
  return best;
}
export const roadDistance = (x, y) =>
  Math.min(...ROADS.map((r) => distToPolyline(x, y, r)));
export const riverDistance = (x, y) => distToPolyline(x, y, RIVER);

export function inLake(x, y) {
  const dx = (x - LAKE.x) / LAKE.rx, dy = (y - LAKE.y) / LAKE.ry;
  return dx * dx + dy * dy < 1;
}
export function inWater(x, y) {
  return inLake(x, y) || riverDistance(x, y) < 46;
}
export function onBridge(x, y) {
  return BRIDGES.some((b) => dist(x, y, b.x, b.y) < 78);
}
// The north-east rises to Sunspire: snow, rock, and slopes too steep to
// climb except on the pilgrim road.
export function elevation(x, y) {
  const peak = Math.max(0, 1 - dist(x, y, 3120, 380) / 980);
  const hills = Math.max(0, 1 - dist(x, y, 700, 620) / 720) * 0.45;
  return peak * peak * 1.15 + hills;
}

// Build the whole vale from one seed: forests, houses, rocks, flowers,
// crystals, villagers. Deterministic — same seed, same world, always.
export function buildWorld(seed = 20261224) {
  const rng = new Rng(seed);
  const noise = makeNoise(seed ^ 0x9e3779b9, 18, 12);
  const trees = [], houses = [], rocks = [], flowers = [], tufts = [], crystals = [];

  const clearOf = (x, y, pad) =>
    roadDistance(x, y) > pad && !inWater(x, y) &&
    LANDMARKS.every((l) => dist(x, y, l.x, l.y) > 90);

  // Forests gather where the noise is high; pines take the cold north.
  for (let i = 0; i < 2600 && trees.length < 1150; i++) {
    const x = rng.range(60, WORLD_W - 60), y = rng.range(60, WORLD_H - 60);
    const density = noise(x / WORLD_W, y / WORLD_H);
    if (rng.float() > density * 1.25 - 0.18) continue;
    if (!clearOf(x, y, 46) || elevation(x, y) > 0.72) continue;
    const pine = y < 900 || elevation(x, y) > 0.3 || rng.chance(0.22);
    trees.push({ x, y, s: rng.range(0.75, 1.35), pine, hue: rng.range(-14, 14), sway: rng.range(0, 6.28) });
  }
  // Emberport: a ring of cottages around the market green.
  const roofColours = ['#c8553d', '#588157', '#3d6e9e', '#b56576', '#e0a458', '#6d597a'];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2 + rng.range(-0.12, 0.12);
    const r = rng.range(120, 205);
    houses.push({
      x: 520 + Math.cos(a) * r, y: 1780 + Math.sin(a) * r * 0.78,
      w: rng.range(62, 92), h: rng.range(48, 66),
      roof: roofColours[i % roofColours.length], chimney: rng.chance(0.7),
    });
  }
  // Pinewatch camp cabins and a couple of lone farmsteads.
  for (const [cx, cy, n] of [[760, 760, 4], [1180, 1560, 2], [2900, 1830, 3]]) {
    for (let i = 0; i < n; i++) {
      houses.push({
        x: cx + rng.range(-130, 130), y: cy + rng.range(-95, 95),
        w: rng.range(54, 76), h: rng.range(42, 56),
        roof: rng.pick(roofColours), chimney: true,
      });
    }
  }
  for (let i = 0; i < 190; i++) {
    const x = rng.range(50, WORLD_W - 50), y = rng.range(50, WORLD_H - 50);
    if (inWater(x, y) || roadDistance(x, y) < 34) continue;
    rocks.push({ x, y, s: rng.range(0.5, 1.6), a: rng.range(0, 6.28), snow: elevation(x, y) > 0.42 });
  }
  for (let i = 0; i < 900; i++) {
    const x = rng.range(30, WORLD_W - 30), y = rng.range(30, WORLD_H - 30);
    if (inWater(x, y) || elevation(x, y) > 0.5) continue;
    flowers.push({ x, y, c: rng.pick(['#ffd166', '#ef476f', '#f8f7ff', '#c77dff', '#ff9f6e']), s: rng.range(2, 4.2) });
  }
  for (let i = 0; i < 1400; i++) {
    const x = rng.range(20, WORLD_W - 20), y = rng.range(20, WORLD_H - 20);
    if (inWater(x, y)) continue;
    tufts.push({ x, y, s: rng.range(5, 11), a: rng.range(-0.5, 0.5) });
  }
  // Star-crystals: the vale's treasure, scattered off the beaten route.
  const crystalSpots = [
    [1760, 560], [1650, 700], [1880, 700], [2620, 900], [2520, 1060],
    [3050, 520], [760, 640], [2150, 1280], [3080, 1860],
  ];
  for (const [x, y] of crystalSpots) crystals.push({ x, y, taken: false, phase: rng.range(0, 6.28) });

  const villagers = [
    { name: 'Mira the baker', home: [470, 1740], colour: '#ef476f' },
    { name: 'Old Fenwick', home: [590, 1830], colour: '#588157' },
    { name: 'Pip', home: [520, 1690], colour: '#ffd166' },
    { name: 'Sister Wren', home: [800, 800], colour: '#c77dff' },
    { name: 'Captain Gull', home: [3030, 1910], colour: '#4cc9f0' },
  ].map((v) => ({ ...v, x: v.home[0], y: v.home[1], tx: v.home[0], ty: v.home[1], wait: rng.range(0, 3), walk: 0 }));

  return { seed, noise, trees, houses, rocks, flowers, tufts, crystals, villagers };
}

// Can a traveller stand here? Water and steep rock say no (unless the
// sky-skiff is carrying you); houses and the windmill say no politely.
export function walkable(world, x, y, bySkiff) {
  if (x < 34 || y < 34 || x > WORLD_W - 34 || y > WORLD_H - 34) return false;
  if (bySkiff) return elevation(x, y) < 1.02;
  if (inWater(x, y) && !onBridge(x, y)) return false;
  if (elevation(x, y) > 0.62 && roadDistance(x, y) > 40) return false;
  for (const h of world.houses) {
    if (Math.abs(x - h.x) < h.w / 2 + 8 && Math.abs(y - h.y) < h.h / 2 + 10) return false;
  }
  if (dist(x, y, 1180, 1500) < 46) return false; // the windmill tower
  if (dist(x, y, 3080, 1960) < 40) return false; // the lighthouse
  return true;
}
