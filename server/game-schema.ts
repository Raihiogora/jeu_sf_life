import type { DatabaseSync } from 'node:sqlite'

export function transaction<T>(db: DatabaseSync, work: () => T): T {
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

export function migrate(db: DatabaseSync, now: number): void {
  transaction(db, () => {
    const { user_version: version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
    if (version === 3) return
    if (version !== 0 && version !== 1 && version !== 2) throw new Error(`Version de sauvegarde SQLite incompatible : ${version}`)

    if (version === 2) {
      addHeadquarters(db)
      return
    }

    if (version === 1) {
      db.exec('ALTER TABLE buildings RENAME TO old_buildings; ALTER TABLE commands RENAME TO old_commands;')
    }

    db.exec(`
      CREATE TABLE planets (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
        seed INTEGER NOT NULL UNIQUE,
        radius INTEGER NOT NULL CHECK (radius >= 0),
        generator_version INTEGER NOT NULL,
        saved_at INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE colonies (
        planet_id INTEGER PRIMARY KEY REFERENCES planets(id),
        ore INTEGER NOT NULL CHECK (ore >= 0),
        alloy INTEGER NOT NULL CHECK (alloy >= 0),
        revision INTEGER NOT NULL CHECK (revision >= 0)
      ) STRICT;

      CREATE TABLE buildings (
        planet_id INTEGER NOT NULL REFERENCES planets(id),
        q INTEGER NOT NULL,
        r INTEGER NOT NULL,
        kind TEXT NOT NULL CHECK (kind IN ('extractor', 'reinforced', 'refinery')),
        production_since INTEGER,
        ready_at INTEGER,
        PRIMARY KEY (planet_id, q, r),
        CHECK ((kind = 'refinery' AND production_since IS NULL)
          OR (kind <> 'refinery' AND production_since IS NOT NULL AND ready_at IS NULL))
      ) STRICT;

      CREATE TABLE commands (
        planet_id INTEGER NOT NULL REFERENCES planets(id),
        id TEXT NOT NULL,
        kind TEXT NOT NULL,
        q INTEGER NOT NULL,
        r INTEGER NOT NULL,
        outcome TEXT NOT NULL,
        amount INTEGER NOT NULL,
        PRIMARY KEY (planet_id, id)
      ) STRICT;
    `)

    if (version === 1) {
      db.prepare(`
        INSERT INTO planets
        SELECT id, 'Planète d’origine', seed, radius, generator_version, ? FROM surface
      `).run(now)
      db.exec(`
        INSERT INTO colonies SELECT id, ore, alloy, revision FROM colony;
        INSERT INTO buildings SELECT 1, q, r, kind, production_since, ready_at FROM old_buildings;
        INSERT INTO commands SELECT 1, id, kind, q, r, outcome, amount FROM old_commands;
        DROP TABLE old_commands;
        DROP TABLE old_buildings;
        DROP TABLE colony;
        DROP TABLE surface;
      `)
    }
    addHeadquarters(db)
  })
}

function addHeadquarters(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE headquarters (
      planet_id INTEGER PRIMARY KEY REFERENCES planets(id),
      q1 INTEGER NOT NULL, r1 INTEGER NOT NULL,
      q2 INTEGER NOT NULL, r2 INTEGER NOT NULL,
      q3 INTEGER NOT NULL, r3 INTEGER NOT NULL
    ) STRICT;
    ALTER TABLE commands ADD COLUMN footprint TEXT;
    PRAGMA user_version = 3;
  `)
}
