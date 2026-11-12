import type { Colony, ColonyAction, ColonyOutcome } from './colony.ts'
import type { Axial } from './hex.ts'
import type { Terrain } from './terrain.ts'

export interface MapCell extends Axial {
  kind: Terrain
  detail: number
}

export interface PlanetSummary {
  id: number
  name: string
  seed: number
  radius: number
  generatorVersion: number
  savedAt: number
}

export interface SurfaceMap extends PlanetSummary {
  cells: MapCell[]
}

export interface ColonySnapshot {
  colony: Colony
  revision: number
  savedAt: number
  serverTime: number
}

export interface ActionRequest {
  id: string
  action: ColonyAction
}

export interface ActionResponse extends ColonySnapshot {
  outcome: ColonyOutcome
  amount: number
}

export function cellKey({ q, r }: Axial): string {
  return `${q},${r}`
}
