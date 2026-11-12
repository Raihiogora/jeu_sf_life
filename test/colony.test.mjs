import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyAction, availableOre, constructionBlock, extractorAt, extractorCapacity,
  extractorCost, newColony, productionIntervalMs,
} from '../src/colony.ts'

const rock = { q: -5, r: -4 }
const otherRock = { q: -4, r: -5 }
const start = 10_000
const build = (colony, cell = rock) => applyAction(colony, { kind: 'build', cell }, start)
const harvest = (colony, now, cell = rock) => applyAction(colony, { kind: 'harvest', cell }, now)

test('la construction sur roche débite le stock et crée un extracteur à ses coordonnées', () => {
  const initial = newColony()
  const result = build(initial)
  assert.equal(result.outcome, 'built')
  assert.equal(result.colony.ore, initial.ore - extractorCost)
  assert.deepEqual(extractorAt(result.colony, rock), { cell: rock, productionSince: start })
  assert.deepEqual(initial, newColony())
})

test('une construction refusée conserve le stock et les bâtiments', () => {
  const initial = newColony()
  assert.equal(build(initial, { q: 0, r: 0 }).outcome, 'terrain')
  assert.equal(build(initial, { q: 16, r: 1 }).outcome, 'outside')
  assert.equal(build(initial, { q: -5, r: -4.25 }).outcome, 'outside')
  const first = build(initial).colony
  const duplicate = build(first)
  assert.equal(duplicate.outcome, 'occupied')
  assert.equal(duplicate.colony, first)
  const second = build(first, otherRock).colony
  assert.equal(second.ore, 0)
  assert.equal(constructionBlock(second, { q: -5, r: -5 }), 'stock')
  assert.equal(build(second, { q: -5, r: -5 }).colony, second)
})

test('chaque extracteur produit à son rythme, même après une longue absence', () => {
  const first = build(newColony()).colony
  const later = start + 2 * productionIntervalMs
  const second = applyAction(first, { kind: 'build', cell: otherRock }, later).colony
  const earlierExtractor = extractorAt(second, rock)
  const laterExtractor = extractorAt(second, otherRock)
  assert.equal(availableOre(earlierExtractor, start - 1), 0)
  assert.equal(availableOre(earlierExtractor, start + productionIntervalMs - 1), 0)
  assert.equal(availableOre(earlierExtractor, start + productionIntervalMs), 1)
  assert.equal(availableOre(earlierExtractor, later), 2)
  assert.equal(availableOre(laterExtractor, later), 0)
  assert.equal(availableOre(laterExtractor, later + 86_400_000), extractorCapacity)
})

test('récolter une réserve partielle conserve le cycle et empêche une double récolte', () => {
  const initial = build(newColony()).colony
  const now = start + productionIntervalMs + 2_000
  const result = harvest(initial, now)
  assert.equal(result.outcome, 'harvested')
  assert.equal(result.amount, 1)
  assert.equal(result.colony.ore, initial.ore + 1)
  const repeat = harvest(result.colony, now)
  assert.equal(repeat.outcome, 'empty')
  assert.equal(repeat.colony, result.colony)
  assert.equal(harvest(result.colony, start + 2 * productionIntervalMs).amount, 1)
  assert.equal(harvest(result.colony, now, otherRock).outcome, 'empty')
})

test('récolter une réserve pleine relance la production à partir de la récolte', () => {
  const initial = build(newColony()).colony
  const now = start + 86_400_000
  const result = harvest(initial, now)
  assert.equal(result.amount, extractorCapacity)
  assert.equal(result.colony.ore, initial.ore + extractorCapacity)
  assert.equal(availableOre(extractorAt(result.colony, rock), now + productionIntervalMs - 1), 0)
  assert.equal(availableOre(extractorAt(result.colony, rock), now + productionIntervalMs), 1)
})
