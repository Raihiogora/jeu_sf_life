import assert from 'node:assert/strict'
import { test } from 'node:test'
import { axialToPixel, hexCorners, hexDistance, hexRegion, pixelToAxial, roundAxial } from '../src/hex.ts'
import { defaultSeed, terrainAt, terrainTypes } from '../src/terrain.ts'

test('les centres se projettent et se retrouvent à différentes tailles', () => {
  for (const size of [7.5, 20, 64]) {
    for (const cell of hexRegion(16)) {
      assert.deepEqual(pixelToAxial(axialToPixel(cell, size), size), cell)
    }
  }
})

test('la conversion choisit la bonne case de chaque côté d’une arête', () => {
  const origin = { q: 0, r: 0 }
  const neighbors = hexRegion(1).filter((cell) => hexDistance(cell) === 1)
  assert.equal(neighbors.length, 6)

  for (const neighbor of neighbors) {
    const center = axialToPixel(neighbor, 20)
    for (const [fraction, expected] of [[0.49, origin], [0.51, neighbor]]) {
      assert.deepEqual(pixelToAxial({ x: center.x * fraction, y: center.y * fraction }, 20), expected)
    }
  }
})

test('l’arrondi corrige la composante cubique la plus éloignée', () => {
  assert.deepEqual(roundAxial({ q: 0.6, r: 0.7 }), { q: 0, r: 1 })
  assert.deepEqual(roundAxial({ q: -0.7, r: -0.6 }), { q: -1, r: 0 })
  assert.deepEqual(roundAxial({ q: 0.3, r: 0.3 }), { q: 0, r: 0 })
  assert.deepEqual(roundAxial({ q: -0.1, r: 0 }), { q: 0, r: 0 })
})

test('la distance axiale est symétrique et tient compte de la troisième coordonnée', () => {
  const a = { q: 2, r: 1 }
  const b = { q: -3, r: -2 }
  assert.equal(hexDistance(a, b), 8)
  assert.equal(hexDistance(b, a), 8)
  assert.equal(hexDistance(a, a), 0)
  assert.equal(hexDistance({ q: -3, r: 3 }), 3)
})

test('la région contient exactement les cases distinctes dans le rayon', () => {
  for (const radius of [0, 1, 4, 16]) {
    const cells = hexRegion(radius)
    assert.equal(cells.length, 1 + 3 * radius * (radius + 1))
    assert.equal(new Set(cells.map(({ q, r }) => `${q},${r}`)).size, cells.length)
    assert.ok(cells.every((cell) => hexDistance(cell) <= radius))
  }
})

test('les sommets définissent un hexagone à pointes verticales', () => {
  const size = 10
  const center = { x: -5, y: 7 }
  const corners = hexCorners(center, size)
  assert.equal(corners.length, 12)
  for (let index = 0; index < corners.length; index += 2) {
    assert.ok(Math.abs(Math.hypot(corners[index] - center.x, corners[index + 1] - center.y) - size) < 1e-10)
  }
  assert.ok(Math.abs(corners[3] - (center.y + size)) < 1e-10)
})

test('le terrain est reproductible quel que soit l’ordre de consultation', () => {
  const cells = hexRegion(16)
  const expected = cells.map((cell) => terrainAt(defaultSeed, cell))
  const reversed = cells.toReversed().map((cell) => terrainAt(defaultSeed, cell))
  assert.deepEqual(reversed.reverse(), expected)
  assert.equal(new Set(expected.map(({ kind }) => kind)).size, Object.keys(terrainTypes).length)
  assert.ok(cells.some((cell, index) => terrainAt(defaultSeed + 1, cell).kind !== expected[index].kind))
})
