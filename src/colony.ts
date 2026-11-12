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

export type Headquarters = [Axial, Axial, Axial]

export interface Colony {
  headquarters?: Headquarters
  ore: number
  alloy: number
  extractors: Extractor[]
  refineries: Refinery[]
}

type BuildingAction = { kind: 'build' | 'build-reinforced' | 'harvest' | 'refine' | 'collect'; cell: Axial }
export type ColonyAction = BuildingAction | { kind: 'found'; cells: Headquarters }
type StandardBuilding = 'extractor' | 'refinery'
type Building = StandardBuilding | 'reinforced-extractor'
type BuildBlock = 'outside' | 'terrain' | 'occupied' | 'stock' | 'alloy'
export type ColonyOutcome = BuildBlock | 'built' | 'empty' | 'harvested'
  | 'no-refinery' | 'busy' | 'waiting' | 'refining' | 'collected'
  | 'headquarters-required' | 'headquarters-exists' | 'headquarters-terrain' | 'headquarters-shape' | 'founded'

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

export function requiresHeadquarters(colony: Colony): boolean {
  return !colony.headquarters && colony.extractors.length === 0 && colony.refineries.length === 0
}

export function isDryGround(kind: Terrain | undefined): boolean {
  return kind === 'plain' || kind === 'ridge' || kind === 'rock'
}

export function headquartersBlock(
  colony: Colony, cells: readonly Axial[], terrain: TerrainLookup = defaultTerrain,
): 'headquarters-terrain' | 'headquarters-shape' | 'occupied' | undefined {
  if (cells.length > 3 || cells.some((cell, index) =>
    cells.slice(index + 1).some((other) => hexDistance(cell, other) !== 1))) {
    return 'headquarters-shape'
  }
  if (cells.some((cell) => !Number.isSafeInteger(cell.q) || !Number.isSafeInteger(cell.r)
    || !isDryGround(terrain(cell)))) return 'headquarters-terrain'
  if (cells.some((cell) => extractorAt(colony, cell) || refineryAt(colony, cell))) return 'occupied'
}

export function constructionBlock(
  colony: Colony, cell: Axial, requested?: Building, terrain: TerrainLookup = defaultTerrain,
): BuildBlock | undefined {
  if (!Number.isInteger(cell.q) || !Number.isInteger(cell.r) || terrain(cell) === undefined) {
    return 'outside'
  }
  if (extractorAt(colony, cell) || refineryAt(colony, cell)
    || colony.headquarters?.some((part) => hexDistance(part, cell) === 0)) return 'occupied'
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

interface ActionResult {
  colony: Colony
  outcome: ColonyOutcome
  amount: number
}

export function applyPlanetAction(
  colony: Colony, action: ColonyAction, now: number, terrain: TerrainLookup = defaultTerrain,
): ActionResult {
  if (action.kind === 'found') {
    if (colony.headquarters) return { colony, outcome: 'headquarters-exists', amount: 0 }
    if (action.cells.length !== 3) return { colony, outcome: 'headquarters-shape', amount: 0 }
    const block = headquartersBlock(colony, action.cells, terrain)
    if (block) return { colony, outcome: block, amount: 0 }
    const [a, b, c] = action.cells
    return {
      colony: { ...colony, headquarters: [{ ...a }, { ...b }, { ...c }] },
      outcome: 'founded',
      amount: 0,
    }
  }

  if (requiresHeadquarters(colony)) return { colony, outcome: 'headquarters-required', amount: 0 }
  return applyAction(colony, action, now, terrain)
}

export function applyAction(
  colony: Colony, action: BuildingAction, now: number, terrain: TerrainLookup = defaultTerrain,
): ActionResult {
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
