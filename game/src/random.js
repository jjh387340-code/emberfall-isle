// Seeded randomness for Emberfall Isle: one clear job — every random choice in
// the game flows from a seed, so the same seed always grows the same island.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Small helper wrapped around one seeded stream. */
export function makeRandom(seed) {
  const next = mulberry32(seed);
  return {
    next,
    /** Float in [min, max). */
    range(min, max) {
      return min + next() * (max - min);
    },
    /** Integer in [min, max]. */
    int(min, max) {
      return Math.floor(this.range(min, max + 1));
    },
    /** True with probability p. */
    chance(p) {
      return next() < p;
    },
    /** One element of an array. */
    pick(list) {
      return list[Math.floor(next() * list.length)];
    },
  };
}

/** Cheap smooth value noise over a seeded grid, for terrain and beach shape. */
export function makeNoise(seed) {
  const rand = makeRandom(seed);
  const grid = new Float32Array(64 * 64);
  for (let i = 0; i < grid.length; i += 1) grid[i] = rand.next();
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, y) {
    const gx = Math.max(0, Math.min(63, Math.floor(x)));
    const gy = Math.max(0, Math.min(63, Math.floor(y)));
    const gx2 = Math.min(63, gx + 1);
    const gy2 = Math.min(63, gy + 1);
    const fx = smooth(x - gx);
    const fy = smooth(y - gy);
    const a = grid[gy * 64 + gx];
    const b = grid[gy * 64 + gx2];
    const c = grid[gy2 * 64 + gx];
    const d = grid[gy2 * 64 + gx2];
    return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
  };
}
