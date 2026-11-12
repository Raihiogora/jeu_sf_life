import { hexDistance } from './hex.ts'
import type { Axial } from './hex.ts'
import { defaultSeed, terrainAt } from './terrain.ts'

export const mapRadius = 16
export const extractorCost = 10
export const productionIntervalMs = 5_000
export const extractorCapacity = 20

export interface Extractor {
  cell: Axial
  productionSince: number
}

export interface Colony {
  ore: number
  extractors: Extractor[]
}

export type ColonyAction = { kind: 'build' | 'harvest'; cell: Axial }
type BuildBlock = 'outside' | 'terrain' | 'occupied' | 'stock'
export type ColonyOutcome = BuildBlock | 'built' | 'empty' | 'harvested'

export function newColony(): Colony {
  return { ore: 20, extractors: [] }
}

export function extractorAt(colony: Colony, { q, r }: Axial): Extractor | undefined {
  return colony.extractors.find((extractor) => extractor.cell.q === q && extractor.cell.r === r)
}

export function constructionBlock(colony: Colony, cell: Axial): BuildBlock | undefined {
  if (!Number.isInteger(cell.q) || !Number.isInteger(cell.r) || hexDistance(cell) > mapRadius) {
    return 'outside'
  }
  if (extractorAt(colony, cell)) return 'occupied'
  if (terrainAt(defaultSeed, cell).kind !== 'rock') return 'terrain'
  if (colony.ore < extractorCost) return 'stock'
}

export function availableOre(extractor: Extractor, now: number): number {
  const cycles = Math.floor((now - extractor.productionSince) / productionIntervalMs)
  return Math.max(0, Math.min(extractorCapacity, cycles))
}

export function applyAction(colony: Colony, action: ColonyAction, now: number): {
  colony: Colony
  outcome: ColonyOutcome
  amount: number
} {
  if (action.kind === 'build') {
    const block = constructionBlock(colony, action.cell)
    if (block) return { colony, outcome: block, amount: 0 }
    return {
      colony: {
        ore: colony.ore - extractorCost,
        extractors: [...colony.extractors, { cell: { ...action.cell }, productionSince: now }],
      },
      outcome: 'built',
      amount: extractorCost,
    }
  }

  const extractor = extractorAt(colony, action.cell)
  const amount = extractor ? availableOre(extractor, now) : 0
  if (!extractor || amount === 0) return { colony, outcome: 'empty', amount: 0 }

  // Keep a partial cycle on harvest, unless production had already stopped at capacity.
  const productionSince = amount === extractorCapacity
    ? now
    : extractor.productionSince + amount * productionIntervalMs

  return {
    colony: {
      ore: colony.ore + amount,
      extractors: colony.extractors.map((item) => item === extractor ? { ...item, productionSince } : item),
    },
    outcome: 'harvested',
    amount,
  }
}
