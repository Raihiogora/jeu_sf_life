import { hexDistance } from './hex.ts'
import type { Axial } from './hex.ts'
import { defaultSeed, terrainAt } from './terrain.ts'

export const mapRadius = 16
export const extractorCost = 10
export const productionIntervalMs = 5_000
export const extractorCapacity = 20
export const refineryCost = 15
export const recipeOre = 5
export const refiningTimeMs = 10_000

export interface Extractor {
  cell: Axial
  productionSince: number
}

export interface Refinery {
  cell: Axial
  readyAt?: number
}

export interface Colony {
  ore: number
  alloy: number
  extractors: Extractor[]
  refineries: Refinery[]
}

export type ColonyAction = { kind: 'build' | 'harvest' | 'refine' | 'collect'; cell: Axial }
export type Building = 'extractor' | 'refinery'
type BuildBlock = 'outside' | 'terrain' | 'occupied' | 'stock'
export type ColonyOutcome = BuildBlock | 'built' | 'empty' | 'harvested'
  | 'no-refinery' | 'busy' | 'waiting' | 'refining' | 'collected'

const buildingCost: Record<Building, number> = { extractor: extractorCost, refinery: refineryCost }

export function newColony(): Colony {
  return { ore: 20, alloy: 0, extractors: [], refineries: [] }
}

export function extractorAt(colony: Colony, { q, r }: Axial): Extractor | undefined {
  return colony.extractors.find((extractor) => extractor.cell.q === q && extractor.cell.r === r)
}

export function refineryAt(colony: Colony, { q, r }: Axial): Refinery | undefined {
  return colony.refineries.find((refinery) => refinery.cell.q === q && refinery.cell.r === r)
}

export function buildingFor(cell: Axial): Building | undefined {
  const { kind } = terrainAt(defaultSeed, cell)
  if (kind === 'rock') return 'extractor'
  if (kind === 'plain') return 'refinery'
}

export function constructionBlock(colony: Colony, cell: Axial): BuildBlock | undefined {
  if (!Number.isInteger(cell.q) || !Number.isInteger(cell.r) || hexDistance(cell) > mapRadius) {
    return 'outside'
  }
  if (extractorAt(colony, cell) || refineryAt(colony, cell)) return 'occupied'
  const building = buildingFor(cell)
  if (!building) return 'terrain'
  if (colony.ore < buildingCost[building]) return 'stock'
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

    const cell = { ...action.cell }
    if (buildingFor(cell) === 'extractor') {
      return {
        colony: {
          ...colony,
          ore: colony.ore - extractorCost,
          extractors: [...colony.extractors, { cell, productionSince: now }],
        },
        outcome: 'built',
        amount: extractorCost,
      }
    }

    return {
      colony: {
        ...colony,
        ore: colony.ore - refineryCost,
        refineries: [...colony.refineries, { cell }],
      },
      outcome: 'built',
      amount: refineryCost,
    }
  }

  if (action.kind !== 'harvest') {
    const refinery = refineryAt(colony, action.cell)
    if (!refinery) return { colony, outcome: 'no-refinery', amount: 0 }

    if (action.kind === 'refine') {
      if (refinery.readyAt !== undefined) return { colony, outcome: 'busy', amount: 0 }
      if (colony.ore < recipeOre) return { colony, outcome: 'stock', amount: 0 }
      return {
        colony: {
          ...colony,
          ore: colony.ore - recipeOre,
          refineries: colony.refineries.map((item) => item === refinery
            ? { ...item, readyAt: now + refiningTimeMs }
            : item),
        },
        outcome: 'refining',
        amount: recipeOre,
      }
    }

    if (refinery.readyAt === undefined || now < refinery.readyAt) {
      return { colony, outcome: 'waiting', amount: 0 }
    }

    return {
      colony: {
        ...colony,
        alloy: colony.alloy + 1,
        refineries: colony.refineries.map((item) => item === refinery ? { cell: item.cell } : item),
      },
      outcome: 'collected',
      amount: 1,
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
      ...colony,
      ore: colony.ore + amount,
      extractors: colony.extractors.map((item) => item === extractor ? { ...item, productionSince } : item),
    },
    outcome: 'harvested',
    amount,
  }
}
