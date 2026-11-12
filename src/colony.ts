import { hexDistance } from './hex.ts'
import type { Axial } from './hex.ts'
import { defaultSeed, terrainAt } from './terrain.ts'
import type { Terrain } from './terrain.ts'

export const mapRadius = 16
export const extractorCost = 10
export const productionIntervalMs = 5_000
export const extractorCapacity = 20
export const reinforcedOreCost = 10
export const reinforcedAlloyCost = 2
export const reinforcedOrePerCycle = 2
export const refineryCost = 15
export const recipeOre = 5
export const refiningTimeMs = 10_000

export interface Extractor {
  cell: Axial
  productionSince: number
  reinforced?: true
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

export type ColonyAction = { kind: 'build' | 'build-reinforced' | 'harvest' | 'refine' | 'collect'; cell: Axial }
type StandardBuilding = 'extractor' | 'refinery'
type Building = StandardBuilding | 'reinforced-extractor'
type BuildBlock = 'outside' | 'terrain' | 'occupied' | 'stock' | 'alloy'
export type ColonyOutcome = BuildBlock | 'built' | 'empty' | 'harvested'
  | 'no-refinery' | 'busy' | 'waiting' | 'refining' | 'collected'

const buildingCost: Record<Building, number> = {
  extractor: extractorCost,
  refinery: refineryCost,
  'reinforced-extractor': reinforcedOreCost,
}

export function newColony(): Colony {
  return { ore: 20, alloy: 0, extractors: [], refineries: [] }
}

export function extractorAt(colony: Colony, { q, r }: Axial): Extractor | undefined {
  return colony.extractors.find((extractor) => extractor.cell.q === q && extractor.cell.r === r)
}

export function refineryAt(colony: Colony, { q, r }: Axial): Refinery | undefined {
  return colony.refineries.find((refinery) => refinery.cell.q === q && refinery.cell.r === r)
}

export type TerrainLookup = (cell: Axial) => Terrain | undefined

function defaultTerrain(cell: Axial): Terrain | undefined {
  if (hexDistance(cell) <= mapRadius) return terrainAt(defaultSeed, cell).kind
}

export function buildingFor(cell: Axial, terrain: TerrainLookup = defaultTerrain): StandardBuilding | undefined {
  const kind = terrain(cell)
  if (kind === 'rock') return 'extractor'
  if (kind === 'plain') return 'refinery'
}

export function constructionBlock(
  colony: Colony, cell: Axial, requested?: Building, terrain: TerrainLookup = defaultTerrain,
): BuildBlock | undefined {
  if (!Number.isInteger(cell.q) || !Number.isInteger(cell.r) || terrain(cell) === undefined) {
    return 'outside'
  }
  if (extractorAt(colony, cell) || refineryAt(colony, cell)) return 'occupied'
  const standard = buildingFor(cell, terrain)
  const building = requested ?? standard
  const requiredTerrainBuilding = building === 'reinforced-extractor' ? 'extractor' : building
  if (!building || standard !== requiredTerrainBuilding) return 'terrain'
  if (colony.ore < buildingCost[building]) return 'stock'
  if (building === 'reinforced-extractor' && colony.alloy < reinforcedAlloyCost) return 'alloy'
}

function orePerCycle(extractor: Extractor): number {
  return extractor.reinforced ? reinforcedOrePerCycle : 1
}

export function availableOre(extractor: Extractor, now: number): number {
  const cycles = Math.floor((now - extractor.productionSince) / productionIntervalMs)
  return Math.max(0, Math.min(extractorCapacity, cycles * orePerCycle(extractor)))
}

export function applyAction(
  colony: Colony, action: ColonyAction, now: number, terrain: TerrainLookup = defaultTerrain,
): {
  colony: Colony
  outcome: ColonyOutcome
  amount: number
} {
  if (action.kind === 'build' || action.kind === 'build-reinforced') {
    const reinforced = action.kind === 'build-reinforced'
    const requested = reinforced ? 'reinforced-extractor' : undefined
    const block = constructionBlock(colony, action.cell, requested, terrain)
    if (block) return { colony, outcome: block, amount: 0 }

    const cell = { ...action.cell }
    if (buildingFor(cell, terrain) === 'extractor') {
      const oreCost = reinforced ? reinforcedOreCost : extractorCost
      const extractor: Extractor = { cell, productionSince: now }
      if (reinforced) extractor.reinforced = true
      return {
        colony: {
          ...colony,
          ore: colony.ore - oreCost,
          alloy: colony.alloy - (reinforced ? reinforcedAlloyCost : 0),
          extractors: [...colony.extractors, extractor],
        },
        outcome: 'built',
        amount: oreCost,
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
    : extractor.productionSince + (amount / orePerCycle(extractor)) * productionIntervalMs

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
