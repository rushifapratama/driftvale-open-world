// random.js — deterministic seeded randomness for DRIFTVALE.
// Every tree, flower and cloud in the vale comes from one seed, so the
// world is identical on every visit and every screenshot is reproducible.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) { this.next = mulberry32(seed); }
  float() { return this.next(); }
  range(lo, hi) { return lo + this.next() * (hi - lo); }
  int(lo, hi) { return Math.floor(this.range(lo, hi + 1)); }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
  chance(p) { return this.next() < p; }
}

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

// Smooth value-noise field, sampled from a coarse seeded grid. Used to
// paint meadow patches, forest floors and snow so biomes blend softly.
export function makeNoise(seed, cellsX, cellsY) {
  const rng = new Rng(seed);
  const grid = [];
  for (let i = 0; i < (cellsX + 1) * (cellsY + 1); i++) grid.push(rng.float());
  const at = (x, y) => grid[y * (cellsX + 1) + x];
  return function noise(u, v) {
    const x = clamp(u, 0, 0.9999) * cellsX;
    const y = clamp(v, 0, 0.9999) * cellsY;
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf);
    return lerp(lerp(at(xi, yi), at(xi + 1, yi), sx),
                lerp(at(xi, yi + 1), at(xi + 1, yi + 1), sx), sy);
  };
}
