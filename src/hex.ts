export interface Axial {
  q: number
  r: number
}

export interface Point {
  x: number
  y: number
}

const root3 = Math.sqrt(3)

export function axialToPixel({ q, r }: Axial, size: number): Point {
  return { x: size * root3 * (q + r / 2), y: size * 1.5 * r }
}

export function roundAxial({ q, r }: Axial): Axial {
  const s = -q - r
  let roundedQ = Math.round(q)
  let roundedR = Math.round(r)
  const roundedS = Math.round(s)
  const errorQ = Math.abs(roundedQ - q)
  const errorR = Math.abs(roundedR - r)
  const errorS = Math.abs(roundedS - s)

  if (errorQ >= errorR && errorQ >= errorS) {
    roundedQ = -roundedR - roundedS
  } else if (errorR >= errorS) {
    roundedR = -roundedQ - roundedS
  }

  return { q: roundedQ || 0, r: roundedR || 0 }
}

export function pixelToAxial({ x, y }: Point, size: number): Axial {
  return roundAxial({ q: (x / root3 - y / 3) / size, r: (2 * y / 3) / size })
}

export function hexDistance(a: Axial, b: Axial = { q: 0, r: 0 }): number {
  const q = a.q - b.q
  const r = a.r - b.r
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r))
}

export function hexRegion(radius: number): Axial[] {
  const cells: Axial[] = []
  for (let q = -radius; q <= radius; q++) {
    const firstR = Math.max(-radius, -q - radius)
    const lastR = Math.min(radius, -q + radius)
    for (let r = firstR; r <= lastR; r++) {
      cells.push({ q: q || 0, r: r || 0 })
    }
  }
  return cells
}

export function hexCorners(center: Point, size: number): number[] {
  const corners: number[] = []
  for (let index = 0; index < 6; index++) {
    const angle = Math.PI / 6 + index * Math.PI / 3
    corners.push(center.x + size * Math.cos(angle), center.y + size * Math.sin(angle))
  }
  return corners
}
