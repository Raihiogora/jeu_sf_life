import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import {
  applyAction, extractorAt, mapRadius, newColony, refineryAt,
} from '../src/colony.ts'
import type { Colony, ColonyOutcome, Extractor, Refinery } from '../src/colony.ts'
import { cellKey } from '../src/game-api.ts'
import type { ActionRequest, ActionResponse, ColonySnapshot, SurfaceMap } from '../src/game-api.ts'
import { hexRegion } from '../src/hex.ts'
import type { Axial } from '../src/hex.ts'
import { defaultSeed, terrainAt } from '../src/terrain.ts'

const schemaVersion = 1
const generatorVersion = 1

type SurfaceRow = Omit<SurfaceMap, 'cells'>
type StockRow = Pick<Colony, 'ore' | 'alloy'> & { revision: number }
interface BuildingRow extends Axial {
  kind: 'extractor' | 'reinforced' | 'refinery'
  productionSince: number | null
  readyAt: number | null
}

export class GameConflict extends Error {}

function transaction<T>(db: DatabaseSync, work: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = work()
    db.exec('COMMIT')
    return result
  } catch (error) {
    if (db.isTransaction) db.exec('ROLLBACK')
    throw error
  }
}

function migrate(db: DatabaseSync): void {
  transaction(db, () => {
    const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
    if (version === schemaVersion) return
    if (version !== 0) throw new Error(`Version de sauvegarde SQLite incompatible : ${version}`)

    db.exec(`
      CREATE TABLE surface (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        seed INTEGER NOT NULL,
        radius INTEGER NOT NULL CHECK (radius >= 0),
        generator_version INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE colony (
        id INTEGER PRIMARY KEY CHECK (id = 1),
        ore INTEGER NOT NULL CHECK (ore >= 0),
        alloy INTEGER NOT NULL CHECK (alloy >= 0),
        revision INTEGER NOT NULL CHECK (revision >= 0)
      ) STRICT;

      CREATE TABLE buildings (
        q INTEGER NOT NULL,
        r INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('extractor', 'reinforced', 'refinery')),
        production_since INTEGER,
        ready_at INTEGER,
        PRIMARY KEY (q, r),
        CHECK ((kind = 'refinery' AND production_since IS NULL)
          OR (kind <> 'refinery' AND production_since IS NOT NULL AND ready_at IS NULL))
      ) STRICT;

      CREATE TABLE commands (
        id TEXT PRIMARY KEY NOT NULL,
        kind TEXT NOT NULL,
        q INTEGER NOT NULL,
        r INTEGER NOT NULL,
        outcome TEXT NOT NULL,
        amount INTEGER NOT NULL
      ) STRICT;
    `)
    db.prepare('INSERT INTO surface VALUES (1, ?, ?, ?)').run(defaultSeed, mapRadius, generatorVersion)
    const initial = newColony()
    db.prepare('INSERT INTO colony VALUES (1, ?, ?, 0)').run(initial.ore, initial.alloy)
    db.exec(`PRAGMA user_version = ${schemaVersion}`)
  })
}

export function openGameStore(path: string, clock: () => number = Date.now) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path, { timeout: 5000 })
  try {
    db.exec('PRAGMA journal_mode = WAL')
    migrate(db)
    return prepareStore(db, clock)
  } catch (error) {
    db.close()
    throw error
  }
}

function prepareStore(db: DatabaseSync, clock: () => number) {
  const surface = db.prepare(`
    SELECT seed, radius, generator_version AS generatorVersion FROM surface WHERE id = 1
  `).get() as unknown as SurfaceRow
  if (surface.generatorVersion !== generatorVersion) {
    throw new Error(`Version de génération incompatible : ${surface.generatorVersion}`)
  }
  const map: SurfaceMap = {
    ...surface,
    cells: hexRegion(surface.radius).map((cell) => ({ ...cell, ...terrainAt(surface.seed, cell) })),
  }
  const terrain = new Map(map.cells.map((cell) => [cellKey(cell), cell.kind]))
  const terrainLookup = (cell: Axial) => terrain.get(cellKey(cell))
  const readRows = db.prepare(`
    SELECT colony.ore, colony.alloy, colony.revision, buildings.q, buildings.r, buildings.kind,
      buildings.production_since AS productionSince, buildings.ready_at AS readyAt
    FROM colony LEFT JOIN buildings ON TRUE WHERE colony.id = 1 ORDER BY buildings.q, buildings.r
  `)
  const saveStocks = db.prepare('UPDATE colony SET ore = ?, alloy = ?, revision = revision + 1 WHERE id = 1')
  const saveBuilding = db.prepare(`
    INSERT INTO buildings (q, r, kind, production_since, ready_at) VALUES (?, ?, ?, ?, ?)
    ON CONFLICT (q, r) DO UPDATE SET kind = excluded.kind, production_since = excluded.production_since,
      ready_at = excluded.ready_at
  `)
  const readCommand = db.prepare('SELECT kind, q, r, outcome, amount FROM commands WHERE id = ?')
  const saveCommand = db.prepare('INSERT INTO commands VALUES (?, ?, ?, ?, ?, ?)')

  function read(): ColonySnapshot {
    const rows = readRows.all() as unknown as (StockRow & BuildingRow)[]
    const { ore, alloy, revision } = rows[0]
    const colony: Colony = { ore, alloy, extractors: [], refineries: [] }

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
    return { colony, revision, serverTime: clock() }
  }

  function writeExtractor({ cell, reinforced, productionSince }: Extractor): void {
    saveBuilding.run(cell.q, cell.r, reinforced ? 'reinforced' : 'extractor', productionSince, null)
  }

  function writeRefinery({ cell, readyAt }: Refinery): void {
    saveBuilding.run(cell.q, cell.r, 'refinery', null, readyAt ?? null)
  }

  function run({ id, action }: ActionRequest): ActionResponse {
    return transaction(db, () => {
      const previous = readCommand.get(id) as { kind: string; q: number; r: number; outcome: ColonyOutcome; amount: number } | undefined
      const { q, r } = action.cell
      const current = read()
      if (previous) {
        if (previous.kind !== action.kind || previous.q !== q || previous.r !== r) {
          throw new GameConflict('Cet identifiant est déjà associé à une autre action.')
        }
        return { ...current, outcome: previous.outcome, amount: previous.amount }
      }

      const { colony, outcome, amount } = applyAction(current.colony, action, current.serverTime, terrainLookup)
      let revision = current.revision
      if (colony !== current.colony) {
        saveStocks.run(colony.ore, colony.alloy)
        const extractor = extractorAt(colony, action.cell)
        const refinery = refineryAt(colony, action.cell)
        if (extractor) writeExtractor(extractor)
        if (refinery) writeRefinery(refinery)
        revision++
      }
      saveCommand.run(id, action.kind, q, r, outcome, amount)
      return { colony, revision, serverTime: current.serverTime, outcome, amount }
    })
  }

  function importColony(colony: Colony): ColonySnapshot {
    return transaction(db, () => {
      if (read().revision !== 0) throw new GameConflict('Une colonie existe déjà sur le serveur.')
      saveStocks.run(colony.ore, colony.alloy)
      for (const extractor of colony.extractors) writeExtractor(extractor)
      for (const refinery of colony.refineries) writeRefinery(refinery)
      return read()
    })
  }

  return { map, terrainLookup, read, run, importColony, close: () => db.close() }
}

export type GameStore = ReturnType<typeof openGameStore>
