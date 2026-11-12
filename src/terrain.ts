import type { Axial } from './hex.ts'

export const terrainTypes = {
  water: { label: 'Eau profonde', color: 0x265475 },
  shoal: { label: 'Hauts-fonds', color: 0x367a89 },
  plain: { label: 'Plaine', color: 0x577f61 },
  ridge: { label: 'Plateau', color: 0x9c805a },
  rock: { label: 'Roche', color: 0xad9c9c },
} as const

export type Terrain = keyof typeof terrainTypes
export const defaultSeed = 22041

function hash(seed: number, q: number, r: number): number {
  let value = seed ^ Math.imul(q, 0x85ebca6b) ^ Math.imul(r, 0xc2b2ae35)
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d)
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b)
  return ((value ^ (value >>> 16)) >>> 0) / 2 ** 32
}

function smooth(fraction: number): number {
  return fraction * fraction * (3 - 2 * fraction)
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function noise(seed: number, q: number, r: number): number {
  const x = Math.floor(q)
  const y = Math.floor(r)
  const u = smooth(q - x)
  const v = smooth(r - y)
  return lerp(
    lerp(hash(seed, x, y), hash(seed, x + 1, y), u),
    lerp(hash(seed, x, y + 1), hash(seed, x + 1, y + 1), u),
    v,
  )
}

export function terrainAt(seed: number, { q, r }: Axial): { kind: Terrain; detail: number } {
  // Sample in a Cartesian frame so the noise is not skewed by the axial basis.
  const x = Math.sqrt(3) * (q + r / 2)
  const y = 1.5 * r
  const elevation = 0.72 * noise(seed, x / 12, y / 12)
    + 0.28 * noise(seed ^ 0x9e3779b9, x / 5, y / 5)

  let kind: Terrain = 'rock'
  if (elevation < 0.34) kind = 'water'
  else if (elevation < 0.45) kind = 'shoal'
  else if (elevation < 0.62) kind = 'plain'
  else if (elevation < 0.72) kind = 'ridge'

  return { kind, detail: hash(seed ^ 0x5bd1e995, q, r) }
}
