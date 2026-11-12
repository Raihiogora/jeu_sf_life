import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyAction, availableOre, extractorAt, extractorCapacity, newColony, productionIntervalMs,
  reinforcedAlloyCost, reinforcedOreCost,
} from '../src/colony.ts'

const rock = { q: -4, r: -5 }
const plain = { q: -3, r: 0 }
const now = 100_000
const funded = () => ({ ...newColony(), ore: reinforcedOreCost, alloy: reinforcedAlloyCost })
const build = (colony, cell = rock) => applyAction(colony, { kind: 'build-reinforced', cell }, now)
const harvest = (colony, time) => applyAction(colony, { kind: 'harvest', cell: rock }, time)

test('la construction débite le minerai et l’alliage sur une roche libre', () => {
  const initial = funded()
  const built = build(initial)
  assert.equal(built.outcome, 'built')
  assert.equal(built.colony.ore, 0)
  assert.equal(built.colony.alloy, 0)
  assert.deepEqual(extractorAt(built.colony, rock), { cell: rock, productionSince: now, reinforced: true })
  assert.deepEqual(initial, funded())
  assert.equal(build(built.colony).outcome, 'occupied')
})

test('un refus de construction conserve les deux stocks et les bâtiments', () => {
  const initial = funded()
  for (const [colony, cell, reason] of [
    [{ ...initial, ore: reinforcedOreCost - 1 }, rock, 'stock'],
    [{ ...initial, alloy: reinforcedAlloyCost - 1 }, rock, 'alloy'],
    [initial, plain, 'terrain'],
    [initial, { q: 17, r: 0 }, 'outside'],
  ]) {
    const denied = build(colony, cell)
    assert.equal(denied.outcome, reason)
    assert.equal(denied.colony, colony)
  }
  const occupied = applyAction(initial, { kind: 'build', cell: rock }, now).colony
  assert.equal(build(occupied).outcome, 'occupied')
})

test('le rythme doublé conserve le cycle partiel après récolte et rechargement', () => {
  const initial = build(funded()).colony
  const restored = JSON.parse(JSON.stringify(initial))
  const extractor = extractorAt(restored, rock)
  assert.equal(availableOre(extractor, now + productionIntervalMs - 1), 0)
  assert.equal(availableOre(extractor, now + productionIntervalMs), 2)
  const first = harvest(restored, now + productionIntervalMs + 500)
  assert.equal(first.amount, 2)
  assert.equal(first.colony.ore, 2)
  assert.equal(harvest(first.colony, now + 2 * productionIntervalMs - 1).outcome, 'empty')
  assert.equal(harvest(first.colony, now + 2 * productionIntervalMs).amount, 2)
  assert.equal(availableOre({ cell: rock, productionSince: now }, now + productionIntervalMs), 1)
})

test('une réserve renforcée pleine redémarre à la date de récolte', () => {
  const initial = build(funded()).colony
  const later = now + 86_400_000
  const full = harvest(initial, later)
  assert.equal(full.amount, extractorCapacity)
  assert.equal(harvest(full.colony, later + productionIntervalMs - 1).outcome, 'empty')
  assert.equal(harvest(full.colony, later + productionIntervalMs).amount, 2)
})
