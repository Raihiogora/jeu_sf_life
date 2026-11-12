import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  applyAction, constructionBlock, newColony, recipeOre, refineryAt, refineryCost, refiningTimeMs,
} from '../src/colony.ts'

const plain = { q: -3, r: 0 }
const secondPlain = { q: -3, r: 1 }
const rock = { q: -5, r: -4 }
const water = { q: 0, r: 0 }
const now = 100_000
const act = (colony, kind, time = now, cell = plain) => applyAction(colony, { kind, cell }, time)

test('une case de plaine libre accueille une raffinerie au coût prévu', () => {
  const initial = newColony()
  const built = act(initial, 'build')
  assert.equal(built.outcome, 'built')
  assert.equal(built.amount, refineryCost)
  assert.equal(built.colony.ore, initial.ore - refineryCost)
  assert.deepEqual(refineryAt(built.colony, plain), { cell: plain })
  assert.equal(constructionBlock(built.colony, plain), 'occupied')
  assert.equal(constructionBlock(initial, water), 'terrain')
  assert.equal(constructionBlock(built.colony, secondPlain), 'stock')
})

test('le lancement débite le minerai une fois et réserve la raffinerie jusqu’à la collecte', () => {
  const built = act({ ...newColony(), ore: 50 }, 'build').colony
  const started = act(built, 'refine')
  assert.equal(started.outcome, 'refining')
  assert.equal(started.colony.ore, built.ore - recipeOre)
  assert.equal(started.colony.alloy, 0)
  assert.equal(refineryAt(started.colony, plain).readyAt, now + refiningTimeMs)
  for (const time of [now, now + refiningTimeMs]) {
    const duplicate = act(started.colony, 'refine', time)
    assert.equal(duplicate.outcome, 'busy')
    assert.equal(duplicate.colony, started.colony)
  }
  assert.equal(act(newColony(), 'refine').outcome, 'no-refinery')
  assert.equal(act({ ...built, ore: recipeOre - 1 }, 'refine').outcome, 'stock')
})

test('le lot sérialisé est récupérable une seule fois après son échéance', () => {
  const built = act({ ...newColony(), ore: 50 }, 'build').colony
  const started = act(built, 'refine').colony
  const resumed = JSON.parse(JSON.stringify(started))
  const early = act(resumed, 'collect', now + refiningTimeMs - 1)
  assert.equal(early.outcome, 'waiting')
  assert.equal(early.colony, resumed)
  const collected = act(resumed, 'collect', now + refiningTimeMs)
  assert.equal(collected.outcome, 'collected')
  assert.equal(collected.colony.alloy, 1)
  assert.equal(collected.colony.ore, resumed.ore)
  assert.equal(refineryAt(collected.colony, plain).readyAt, undefined)
  assert.equal(act(collected.colony, 'collect', now + refiningTimeMs).outcome, 'waiting')
  assert.equal(act(collected.colony, 'refine', now + refiningTimeMs).outcome, 'refining')
})

test('la construction et la récolte d’un extracteur conservent les données de raffinage', () => {
  const initial = { ...newColony(), ore: 50, alloy: 2 }
  const refinery = act(initial, 'build').colony
  const refining = act(refinery, 'refine').colony
  const extract = act(refining, 'build', now, rock).colony
  const harvested = act(extract, 'harvest', now + 5_000, rock).colony
  assert.equal(harvested.ore, extract.ore + 1)
  assert.equal(harvested.alloy, refining.alloy)
  assert.deepEqual(harvested.refineries, refining.refineries)
})
