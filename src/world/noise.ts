// Deterministic value noise shared by the 3D course terrain (src/world/) and
// the bake tool: the same inputs give the same heights in Node and the
// browser, so a baked world matches a live build bit for bit.

function hash(ix: number, iz: number, seed: number) {
  let h = Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + Math.imul(seed, 982451653)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
function value(x: number, z: number, seed: number) {
  const ix = Math.floor(x),
    iz = Math.floor(z),
    fx = x - ix,
    fz = z - iz,
    ux = fx * fx * (3 - 2 * fx),
    uz = fz * fz * (3 - 2 * fz)
  const a = hash(ix, iz, seed),
    b = hash(ix + 1, iz, seed),
    c = hash(ix, iz + 1, seed),
    d = hash(ix + 1, iz + 1, seed)
  return (a + (b - a) * ux + (c - a) * uz + (a - b - c + d) * ux * uz) * 2 - 1
}
export function fbm(x: number, z: number, seed = 1, octaves = 4) {
  let s = 0,
    a = 0.5,
    f = 1
  for (let i = 0; i < octaves; i++) {
    s += a * value(x * f, z * f, seed + i * 17)
    a *= 0.5
    f *= 2.03
  }
  return s
}
export function ridged(x: number, z: number, seed = 5, octaves = 4) {
  let s = 0,
    a = 0.5,
    f = 1
  for (let i = 0; i < octaves; i++) {
    s += a * (1 - Math.abs(value(x * f, z * f, seed + i * 31)))
    a *= 0.5
    f *= 2.1
  }
  return s
}
export const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}
/** Seeded LCG in 0..1 (scatter placement). */
export function seeded(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}
