/** Repeatable pseudo-random value in 0…1 for a grid point. */
export function hash(x: number, y: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise in 0…1. `period` makes it wrap along x (used for longitude). */
export function noise(x: number, y: number, period = 0) {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const u = smooth(x - x0);
  const v = smooth(y - y0);
  const wrap = (n: number) => (period ? ((n % period) + period) % period : n);
  const l = wrap(x0);
  const r = wrap(x0 + 1);
  const top = hash(l, y0) * (1 - u) + hash(r, y0) * u;
  const bottom = hash(l, y0 + 1) * (1 - u) + hash(r, y0 + 1) * u;
  return top * (1 - v) + bottom * v;
}
