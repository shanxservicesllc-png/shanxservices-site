// Seeded PRNG (mulberry32). Two independent streams exist in the game:
//  - simulation RNG: owned by the Director, drives gameplay, part of replay determinism
//  - VFX RNG: cosmetic only (arcs, sparks). Never read by simulation code.
// Math.random() is not used anywhere in simulation code.

export function mulberry32(seed) {
  let a = seed >>> 0;
  const rng = function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.int = (n) => Math.floor(rng() * n);
  rng.range = (lo, hi) => lo + (hi - lo) * rng();
  rng.state = () => a;
  return rng;
}

// Derive a stable sub-seed (e.g. per stage) from a base seed and a label.
export function deriveSeed(seed, label) {
  let h = (seed ^ 0x9e3779b9) >>> 0;
  for (let i = 0; i < label.length; i++) {
    h = Math.imul(h ^ label.charCodeAt(i), 0x01000193) >>> 0;
  }
  return h >>> 0;
}
