import { randomInt } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { applyPlanetAction, extractorAt, isDryGround, mapRadius, newColony, refineryAt } from '../src/colony.ts'
import type { Colony, ColonyOutcome, Extractor, Headquarters, Refinery } from '../src/colony.ts'
import type { ActionRequest, ActionResponse, ColonySnapshot, PlanetSummary, SurfaceMap } from '../src/game-api.ts'
import { hexDistance, hexRegion } from '../src/hex.ts'
import type { Axial } from '../src/hex.ts'
import { defaultSeed, terrainAt } from '../src/terrain.ts'
import { migrate, transaction } from './game-schema.ts'

const generatorVersion = 1

type HeadquartersRow = { q1: number | null; r1: number; q2: number; r2: number; q3: number; r3: number }
const neighborOffsets: Axial[] = [
  { q: 1, r: 0 }, { q: 0, r: 1 }, { q: -1, r: 1 },
  { q: -1, r: 0 }, { q: 0, r: -1 }, { q: 1, r: -1 },
]

function hasHeadquartersSite(seed: number): boolean {
  const terrain = surfaceTerrain(seed, mapRadius)
  return hexRegion(mapRadius).some(({ q, r }) => isDryGround(terrain({ q, r }))
    && neighborOffsets.some((offset, index) => {
      const next = neighborOffsets[(index + 1) % neighborOffsets.length]
      return isDryGround(terrain({ q: q + offset.q, r: r + offset.r }))
        && isDryGround(terrain({ q: q + next.q, r: r + next.r }))
    }))
}

type StockRow = Pick<Colony, 'ore' | 'alloy'> & { revision: number; savedAt: number }
interface BuildingRow extends Axial {
  kind: 'extractor' | 'reinforced' | 'refinery'
  productionSince: number | null
  readyAt: number | null
}

export class GameConflict extends Error {}

export function surfaceTerrain(seed: number, radius: number) {
  return (cell: Axial) => hexDistance(cell) <= radius ? terrainAt(seed, cell).kind : undefined
}

export function openGameStore(path: string, clock: () => number = Date.now) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path, { timeout: 5000 })
  try {
    db.exec('PRAGMA journal_mode = WAL')
    migrate(db, clock())
    return prepareStore(db, clock)
  } catch (error) {
    db.close()
    throw error
  }
}

function prepareStore(db: DatabaseSync, clock: () => number) {
  const planetColumns = 'id, name, seed, radius, generator_version AS generatorVersion, saved_at AS savedAt'
  const readPlanet = db.prepare(`SELECT ${planetColumns} FROM planets WHERE id = ?`)
  const readPlanets = db.prepare(`SELECT ${planetColumns} FROM planets ORDER BY saved_at DESC, id DESC`)
  const hasSeed = db.prepare('SELECT 1 FROM planets WHERE seed = ?')
  const addPlanet = db.prepare(`
    INSERT INTO planets (name, seed, radius, generator_version, saved_at) VALUES (?, ?, ?, ?, ?)
  `)
  const addColony = db.prepare('INSERT INTO colonies VALUES (?, ?, ?, ?)')
  const readRows = db.prepare(`
    SELECT colonies.ore, colonies.alloy, colonies.revision, planets.saved_at AS savedAt,
      buildings.q, buildings.r, buildings.kind, buildings.production_since AS productionSince,
      buildings.ready_at AS readyAt, headquarters.q1, headquarters.r1,
      headquarters.q2, headquarters.r2, headquarters.q3, headquarters.r3
    FROM colonies JOIN planets ON planets.id = colonies.planet_id
    LEFT JOIN buildings ON buildings.planet_id = colonies.planet_id
    LEFT JOIN headquarters ON headquarters.planet_id = colonies.planet_id
    WHERE colonies.planet_id = ? ORDER BY buildings.q, buildings.r
  `)
  const saveStocks = db.prepare('UPDATE colonies SET ore = ?, alloy = ?, revision = revision + 1 WHERE planet_id = ?')
  const touchPlanet = db.prepare('UPDATE planets SET saved_at = ? WHERE id = ?')
  const saveBuilding = db.prepare(`
    INSERT INTO buildings (planet_id, q, r, kind, production_since, ready_at) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (planet_id, q, r) DO UPDATE SET kind = excluded.kind,
      production_since = excluded.production_since, ready_at = excluded.ready_at
  `)
  const readCommand = db.prepare('SELECT kind, q, r, outcome, amount, footprint FROM commands WHERE planet_id = ? AND id = ?')
  const saveCommand = db.prepare('INSERT INTO commands VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
  const saveHeadquarters = db.prepare('INSERT INTO headquarters VALUES (?, ?, ?, ?, ?, ?, ?)')
  const readVersion = db.prepare('SELECT count(*) + coalesce(sum(revision), 0) AS version FROM colonies')

  function summary(id: number): PlanetSummary | undefined {
    return readPlanet.get(id) as unknown as PlanetSummary | undefined
  }

  function writeExtractor(id: number, { cell, reinforced, productionSince }: Extractor): void {
    saveBuilding.run(id, cell.q, cell.r, reinforced ? 'reinforced' : 'extractor', productionSince, null)
  }

  function writeRefinery(id: number, { cell, readyAt }: Refinery): void {
    saveBuilding.run(id, cell.q, cell.r, 'refinery', null, readyAt ?? null)
  }

  function create(name: string, legacy?: Colony): PlanetSummary {
    return transaction(db, () => {
      let seed = defaultSeed
      if (legacy) {
        if (hasSeed.get(seed)) throw new GameConflict('La planète d’origine existe déjà.')
      } else {
        do {
          seed = randomInt(1, 2 ** 31)
        } while (seed === defaultSeed || hasSeed.get(seed) || !hasHeadquartersSite(seed))
      }

      const id = Number(addPlanet.run(name, seed, mapRadius, generatorVersion, clock()).lastInsertRowid)
      const colony = legacy ?? newColony()
      addColony.run(id, colony.ore, colony.alloy, legacy ? 1 : 0)
      for (const extractor of colony.extractors) writeExtractor(id, extractor)
      for (const refinery of colony.refineries) writeRefinery(id, refinery)
      return summary(id)!
    })
  }

  function planet(id: number) {
    const surface = summary(id)
    if (!surface) return undefined
    if (surface.generatorVersion !== generatorVersion) {
      throw new Error(`Version de génération incompatible : ${surface.generatorVersion}`)
    }
    const terrainLookup = surfaceTerrain(surface.seed, surface.radius)

    function map(): SurfaceMap {
      return {
        ...surface!,
        cells: hexRegion(surface!.radius).map((cell) => ({ ...cell, ...terrainAt(surface!.seed, cell) })),
      }
    }

    function read(): ColonySnapshot {
      const rows = readRows.all(id) as unknown as (StockRow & BuildingRow & HeadquartersRow)[]
      const { ore, alloy, revision, savedAt, q1, r1, q2, r2, q3, r3 } = rows[0]
      const colony: Colony = { ore, alloy, extractors: [], refineries: [] }
      if (q1 !== null) colony.headquarters = [{ q: q1, r: r1 }, { q: q2, r: r2 }, { q: q3, r: r3 }]
      for (const { q, r, kind, productionSince, readyAt } of rows) {
        if (kind === 'refinery') {
          const refinery: Refinery = { cell: { q, r } }
          if (readyAt !== null) refinery.readyAt = readyAt
          colony.refineries.push(refinery)
        } else if (productionSince !== null) {
          const extractor: Extractor = { cell: { q, r }, productionSince }
          if (kind === 'reinforced') extractor.reinforced = true
          colony.extractors.push(extractor)
        }
      }
      return { colony, revision, savedAt, serverTime: clock() }
    }

    function run({ id: commandId, action }: ActionRequest): ActionResponse {
      return transaction(db, () => {
        const previous = readCommand.get(id, commandId) as
          { kind: string; q: number; r: number; outcome: ColonyOutcome; amount: number; footprint: string | null } | undefined
        const { q, r } = action.kind === 'found' ? { q: 0, r: 0 } : action.cell
        const footprint = action.kind === 'found' ? JSON.stringify(action.cells) : null
        const current = read()
        if (previous) {
          if (previous.kind !== action.kind || previous.q !== q || previous.r !== r || previous.footprint !== footprint) {
            throw new GameConflict('Cet identifiant est déjà associé à une autre action.')
          }
          return { ...current, outcome: previous.outcome, amount: previous.amount }
        }

        const { colony, outcome, amount } = applyPlanetAction(current.colony, action, current.serverTime, terrainLookup)
        let { revision, savedAt } = current
        if (colony !== current.colony) {
          saveStocks.run(colony.ore, colony.alloy, id)
          savedAt = current.serverTime
          touchPlanet.run(savedAt, id)
          if (action.kind === 'found' && colony.headquarters) {
            const [a, b, c]: Headquarters = colony.headquarters
            saveHeadquarters.run(id, a.q, a.r, b.q, b.r, c.q, c.r)
          } else if (action.kind !== 'found') {
            const extractor = extractorAt(colony, action.cell)
            const refinery = refineryAt(colony, action.cell)
            if (extractor) writeExtractor(id, extractor)
            if (refinery) writeRefinery(id, refinery)
          }
          revision++
        }
        saveCommand.run(id, commandId, action.kind, q, r, outcome, amount, footprint)
        return { colony, revision, savedAt, serverTime: current.serverTime, outcome, amount }
      })
    }

    function importColony(colony: Colony): ColonySnapshot {
      return transaction(db, () => {
        if (read().revision !== 0) throw new GameConflict('Une colonie existe déjà sur cette planète.')
        saveStocks.run(colony.ore, colony.alloy, id)
        touchPlanet.run(clock(), id)
        for (const extractor of colony.extractors) writeExtractor(id, extractor)
        for (const refinery of colony.refineries) writeRefinery(id, refinery)
        return read()
      })
    }

    return { summary: surface, map, terrainLookup, read, run, importColony }
  }

  return {
    list: () => readPlanets.all() as unknown as PlanetSummary[],
    changeVersion: () => (readVersion.get() as { version: number }).version,
    create, planet, close: () => db.close(),
  }
}

export type GameStore = ReturnType<typeof openGameStore>
