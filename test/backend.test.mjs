import assert from 'node:assert/strict'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { test } from 'node:test'
import { backUpIfChanged } from '../server/backups.ts'
import { apiPath, createGameApi } from '../server/game-http.ts'
import { openGameStore } from '../server/game-store.ts'

async function start(path, clock) {
  const store = openGameStore(path, clock)
  const api = createGameApi(store)
  const server = createServer((request, response) => {
    void api(request, response, apiPath(request.url) ?? '')
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  const url = `http://127.0.0.1:${server.address().port}`
  return {
    get: (path) => fetch(url + path),
    post: (path, value, headers) => fetch(url + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify(value),
    }),
    close: async () => {
      await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
      store.close()
    },
  }
}

const list = '/api/planets'
const resource = (id, part) => `${list}/${id}/${part}`
const body = async (promise) => (await promise).json()
const plain = { q: -3, r: 0 }
const rock = { q: -5, r: -4 }
const rock2 = { q: -4, r: -5 }

function action(id, kind, cell) {
  return { id, action: kind === 'found' ? { kind, cells: cell } : { kind, cell } }
}

function dryTriangle(map, excluded) {
  const dry = new Set(map.cells.filter(({ kind, q, r }) =>
    ['plain', 'ridge', 'rock'].includes(kind) && (q !== excluded?.q || r !== excluded?.r))
    .map(({ q, r }) => `${q},${r}`))
  const offsets = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]]
  for (const { q, r } of map.cells) {
    for (let index = 0; index < offsets.length; index++) {
      const [x1, y1] = offsets[index]
      const [x2, y2] = offsets[(index + 1) % offsets.length]
      const cells = [{ q, r }, { q: q + x1, r: r + y1 }, { q: q + x2, r: r + y2 }]
      if (cells.every(({ q, r }) => dry.has(`${q},${r}`))) return cells
    }
  }
  assert.fail('Aucun site de fondation disponible.')
}

async function create(server, name, legacy) {
  const response = await server.post(list, { name, legacy })
  assert.equal(response.status, 201)
  return response.json()
}

async function run(server, planet, id, kind, cell) {
  const response = await server.post(resource(planet, 'actions'), action(id, kind, cell))
  assert.equal(response.status, 200)
  return response.json()
}

test('la création sauvegarde deux cartes et deux colonies indépendantes', async (t) => {
  let now = 100_000
  const server = await start(':memory:', () => now)
  t.after(() => server.close())
  assert.deepEqual(await body(server.get(list)), [])
  assert.equal((await server.post(list, { name: '   ' })).status, 400)
  const a = await create(server, '  Aster  ')
  const b = await create(server, 'Borealis')
  assert.equal(a.name, 'Aster')
  assert.notEqual(a.id, b.id)
  assert.notEqual(a.seed, b.seed)
  assert.deepEqual((await body(server.get(list))).map(({ id }) => id), [b.id, a.id])
  const mapA = await body(server.get(resource(a.id, 'map')))
  const mapB = await body(server.get(resource(b.id, 'map')))
  assert.equal(mapA.cells.length, 817)
  assert.notDeepEqual(mapA.cells, mapB.cells)
  assert.deepEqual(await body(server.get(resource(a.id, 'map'))), mapA)

  now++
  const rockA = mapA.cells.find(({ kind }) => kind === 'rock')
  const rockB = mapB.cells.find(({ kind }) => kind === 'rock')
  assert.equal((await run(server, a.id, 'blocked', 'build', rockA)).outcome, 'headquarters-required')
  assert.equal((await run(server, a.id, 'found', 'found', dryTriangle(mapA, rockA))).outcome, 'founded')
  assert.equal((await run(server, a.id, 'build', 'build', rockA)).outcome, 'built')
  const untouched = await body(server.get(resource(b.id, 'colony')))
  assert.equal(untouched.colony.ore, 20)
  assert.equal(untouched.colony.extractors.length, 0)
  assert.equal((await body(server.get(list)))[0].savedAt, now)
  assert.equal((await run(server, b.id, 'found', 'found', dryTriangle(mapB, rockB))).outcome, 'founded')
  assert.equal((await run(server, b.id, 'build', 'build', rockB)).outcome, 'built')
  assert.equal((await server.get(resource(99, 'map'))).status, 404)
})

test('le serveur valide les commandes, le terrain et les méthodes', async (t) => {
  const server = await start(':memory:')
  t.after(() => server.close())
  const { id } = await create(server, 'Aster')
  const map = await body(server.get(resource(id, 'map')))
  const plains = map.cells.find(({ kind }) => kind === 'plain')
  const actions = resource(id, 'actions')
  assert.equal((await run(server, id, 'found', 'found', dryTriangle(map, plains))).outcome, 'founded')
  assert.equal((await run(server, id, 'outside', 'build', { q: 30, r: 0 })).outcome, 'outside')
  assert.equal((await run(server, id, 'wrong-terrain', 'build-reinforced', plains)).outcome, 'terrain')
  assert.equal((await server.post(actions, action('bad', 'unknown', plains))).status, 400)
  assert.equal((await server.post(actions, action('bad', 'build', { q: 1.5, r: 0 }))).status, 400)
  assert.equal((await server.post(actions, action('bad', 'build', plains), { Origin: 'https://example.com' })).status, 403)
  assert.equal((await server.get(actions)).status, 405)
})

test('la planète, le lot et le journal des actions survivent à un redémarrage', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sf-life-sqlite-'))
  let server
  t.after(async () => {
    await server?.close()
    await rm(dir, { recursive: true, force: true })
  })

  let now = 100_000
  const path = join(dir, 'save.sqlite')
  server = await start(path, () => now)
  const { id } = await create(server, 'Aster')
  const map = await body(server.get(resource(id, 'map')))
  const cell = map.cells.find(({ kind }) => kind === 'plain')
  const placement = dryTriangle(map, cell)
  const founded = await run(server, id, 'found', 'found', placement)
  assert.equal(founded.outcome, 'founded')
  assert.equal(founded.colony.ore, 20)
  assert.equal((await run(server, id, 'refinery', 'build', cell)).colony.ore, 5)
  const started = await run(server, id, 'lot', 'refine', cell)
  assert.equal(started.colony.ore, 0)
  assert.equal(started.colony.refineries[0].readyAt, 110_000)
  await server.close()

  now = 109_999
  server = await start(path, () => now)
  assert.equal((await body(server.get(list)))[0].name, 'Aster')
  assert.deepEqual((await body(server.get(resource(id, 'map')))).cells, map.cells)
  const reopened = await body(server.get(resource(id, 'colony')))
  assert.deepEqual(reopened.colony.headquarters, founded.colony.headquarters)
  assert.equal((await run(server, id, 'found', 'found', placement.toReversed())).revision, reopened.revision)
  assert.equal((await run(server, id, 'early', 'collect', cell)).outcome, 'waiting')
  assert.equal((await run(server, id, 'lot', 'refine', cell)).revision, started.revision)
  now++
  const collected = await run(server, id, 'collect', 'collect', cell)
  assert.equal(collected.colony.alloy, 1)
  assert.equal((await run(server, id, 'collect', 'collect', cell)).revision, collected.revision)
  assert.equal((await run(server, id, 'collect-again', 'collect', cell)).outcome, 'waiting')
  assert.equal((await server.post(resource(id, 'actions'), action('collect', 'build', rock))).status, 409)
})

test('la migration conserve la planète v0.5, les bâtiments et les commandes', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sf-life-migration-'))
  const path = join(dir, 'save.sqlite')
  const db = new DatabaseSync(path)
  db.exec(`
    CREATE TABLE surface (id INTEGER PRIMARY KEY, seed INTEGER, radius INTEGER, generator_version INTEGER);
    CREATE TABLE colony (id INTEGER PRIMARY KEY, ore INTEGER, alloy INTEGER, revision INTEGER);
    CREATE TABLE buildings (q INTEGER, r INTEGER, kind TEXT, production_since INTEGER, ready_at INTEGER);
    CREATE TABLE commands (id TEXT PRIMARY KEY, kind TEXT, q INTEGER, r INTEGER, outcome TEXT, amount INTEGER);
    INSERT INTO surface VALUES (1, 22041, 16, 1);
    INSERT INTO colony VALUES (1, 10, 2, 4);
    INSERT INTO buildings VALUES (-5, -4, 'extractor', 100000, NULL), (-3, 0, 'refinery', NULL, 111000);
    INSERT INTO commands VALUES ('old-build', 'build', -5, -4, 'built', 10);
    PRAGMA user_version = 1;
  `)
  db.close()
  const server = await start(path, () => 110_000)
  t.after(async () => {
    await server.close()
    await rm(dir, { recursive: true, force: true })
  })
  const [migrated] = await body(server.get(list))
  assert.equal(migrated.name, 'Planète d’origine')
  assert.equal(migrated.seed, 22041)
  const replay = await run(server, migrated.id, 'old-build', 'build', rock)
  assert.equal(replay.revision, 4)
  assert.equal(replay.colony.ore, 10)
  assert.equal(replay.colony.alloy, 2)
  assert.equal(replay.colony.refineries[0].readyAt, 111_000)
  assert.equal(replay.colony.extractors[0].productionSince, 100_000)
})

test('l’import historique est validé, unique et isolé des autres planètes', async (t) => {
  const server = await start(':memory:')
  t.after(() => server.close())
  const legacy = { seed: 22041, colony: { ore: 10, alloy: 2, extractors: [] } }
  assert.equal((await server.post(list, { name: 'Import', legacy: { ...legacy, seed: 123 } })).status, 400)
  assert.equal((await server.post(list, {
    name: 'Import', legacy: { ...legacy, colony: {
      ...legacy.colony, extractors: [{ cell: rock, productionSince: 1 }, { cell: rock, productionSince: 2 }],
    } },
  })).status, 400)
  assert.deepEqual(await body(server.get(list)), [])

  const { id } = await create(server, 'Import', legacy)
  const map = await body(server.get(resource(id, 'map')))
  const placement = dryTriangle({ cells: map.cells.filter(({ q, r }) => q !== rock.q || r !== rock.r) }, rock2)
  assert.equal((await run(server, id, 'found', 'found', placement)).outcome, 'founded')
  assert.equal((await server.post(list, { name: 'Import bis', legacy })).status, 409)
  assert.equal((await server.post(resource(id, 'import'), legacy)).status, 409)
  const results = await Promise.all([
    run(server, id, 'one', 'build-reinforced', rock),
    run(server, id, 'two', 'build-reinforced', rock2),
  ])
  assert.deepEqual(results.map(({ outcome }) => outcome).sort(), ['built', 'stock'])
  const { colony, revision } = await body(server.get(resource(id, 'colony')))
  assert.equal(colony.ore, 0)
  assert.equal(colony.alloy, 0)
  assert.equal(colony.extractors.length, 1)
  assert.equal(colony.extractors[0].reinforced, true)
  assert.equal(revision, 3)
})

test('les copies SQLite contiennent les planètes et évitent les versions inchangées', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sf-life-backups-'))
  const path = join(dir, 'save.sqlite')
  const store = openGameStore(path)
  t.after(async () => {
    store.close()
    await rm(dir, { recursive: true, force: true })
  })
  assert.equal(await backUpIfChanged(path, store.changeVersion()), false)
  for (const name of ['Aster', 'Borealis', 'Cérès', 'Dione']) {
    store.create(name)
    assert.equal(await backUpIfChanged(path, store.changeVersion()), true)
    assert.equal(await backUpIfChanged(path, store.changeVersion()), false)
  }
  const backups = `${path}.backups`
  assert.deepEqual((await readdir(backups)).sort(), ['planetes-2.sqlite', 'planetes-3.sqlite', 'planetes-4.sqlite'])
  const copy = new DatabaseSync(join(backups, 'planetes-4.sqlite'), { readOnly: true })
  try {
    assert.equal(copy.prepare('PRAGMA quick_check').get().quick_check, 'ok')
    assert.equal(copy.prepare('SELECT count(*) AS total FROM planets').get().total, 4)
  } finally {
    copy.close()
  }
})

test('la fondation bloque le jeu et réserve définitivement ses trois cases', async (t) => {
  const server = await start(':memory:')
  t.after(() => server.close())
  const { id } = await create(server, 'Fondation')
  const map = await body(server.get(resource(id, 'map')))
  const placement = dryTriangle(map)
  const cell = placement[0]
  assert.equal((await run(server, id, 'harvest', 'harvest', cell)).outcome, 'headquarters-required')
  assert.equal((await run(server, id, 'bad-shape', 'found', [cell, cell, placement[2]])).outcome, 'headquarters-shape')
  assert.equal((await server.post(resource(id, 'actions'), action('short', 'found', placement.slice(0, 2)))).status, 400)
  const outside = [{ q: 25, r: 0 }, { q: 26, r: 0 }, { q: 25, r: 1 }]
  assert.equal((await run(server, id, 'outside-map', 'found', outside)).outcome, 'headquarters-terrain')
  const results = await Promise.all([
    run(server, id, 'foundation', 'found', placement),
    run(server, id, 'second', 'found', placement),
  ])
  assert.deepEqual(results.map(({ outcome }) => outcome).sort(), ['founded', 'headquarters-exists'])
  assert.ok(results.every((result) => result.colony.headquarters.length === 3 && result.revision === 1))
  assert.equal((await run(server, id, 'occupied', 'build', cell)).outcome, 'occupied')
})
