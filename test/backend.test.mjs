import assert from 'node:assert/strict'
import { mkdtemp, rm } from 'node:fs/promises'
import { createServer } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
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

const plain = { q: -3, r: 0 }
const rock = { q: -5, r: -4 }
const rock2 = { q: -4, r: -5 }

function action(id, kind, cell) {
  return { id, action: { kind, cell } }
}

async function run(server, id, kind, cell) {
  const response = await server.post('/api/actions', action(id, kind, cell))
  assert.equal(response.status, 200)
  return response.json()
}

test('la carte servie est déterministe et les actions suivent son terrain', async (t) => {
  const server = await start(':memory:')
  t.after(() => server.close())
  const first = await (await server.get('/api/map')).json()
  const second = await (await server.get('/api/map')).json()
  assert.deepEqual(first, second)
  assert.equal(first.cells.length, 817)
  assert.equal(first.cells.find(({ q, r }) => q === rock.q && r === rock.r).kind, 'rock')
  assert.equal(first.cells.find(({ q, r }) => q === plain.q && r === plain.r).kind, 'plain')
  assert.equal((await run(server, 'outside', 'build', { q: 30, r: 0 })).outcome, 'outside')
  assert.equal((await run(server, 'wrong-terrain', 'build-reinforced', plain)).outcome, 'terrain')
  assert.equal((await server.post('/api/actions', action('bad', 'unknown', plain))).status, 400)
  assert.equal((await server.post('/api/actions', action('bad', 'build', { q: 1.5, r: 0 }))).status, 400)
  assert.equal((await server.post('/api/actions', action('bad', 'build', rock), { Origin: 'https://example.com' })).status, 403)
  assert.equal((await server.get('/api/actions')).status, 405)
})

test('un lot et le journal des actions survivent à un redémarrage sur SQLite', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'sf-life-sqlite-'))
  let server
  t.after(async () => {
    await server?.close()
    await rm(dir, { recursive: true, force: true })
  })

  let now = 100_000
  const path = join(dir, 'save.sqlite')
  server = await start(path, () => now)
  const map = await (await server.get('/api/map')).json()
  assert.equal((await run(server, 'refinery', 'build', plain)).colony.ore, 5)
  const started = await run(server, 'lot', 'refine', plain)
  assert.equal(started.colony.ore, 0)
  assert.equal(started.colony.refineries[0].readyAt, 110_000)

  await server.close()
  now = 109_999
  server = await start(path, () => now)
  assert.deepEqual(await (await server.get('/api/map')).json(), map)
  assert.equal((await run(server, 'early', 'collect', plain)).outcome, 'waiting')
  assert.equal((await run(server, 'lot', 'refine', plain)).revision, started.revision)
  now++
  const collected = await run(server, 'collect', 'collect', plain)
  assert.equal(collected.colony.alloy, 1)
  assert.equal((await run(server, 'collect', 'collect', plain)).revision, collected.revision)
  assert.equal((await run(server, 'collect-again', 'collect', plain)).outcome, 'waiting')
  assert.equal((await server.post('/api/actions', action('collect', 'build', rock))).status, 409)
})

test('un import historique se valide avant écriture et ne peut remplacer une partie', async (t) => {
  const now = 200_000
  const server = await start(':memory:', () => now)
  t.after(() => server.close())
  const { seed } = await (await server.get('/api/map')).json()
  const colony = { ore: 10, extractors: [{ cell: rock, productionSince: now - 5_000 }] }
  assert.equal((await server.post('/api/import', { seed: seed + 1, colony })).status, 400)
  assert.equal((await server.post('/api/import', {
    seed, colony: { ...colony, extractors: [...colony.extractors, ...colony.extractors] },
  })).status, 400)
  assert.equal((await (await server.get('/api/colony')).json()).revision, 0)

  const response = await server.post('/api/import', { seed, colony })
  assert.equal(response.status, 200)
  assert.deepEqual((await response.json()).colony, { ...colony, alloy: 0, refineries: [] })
  assert.equal((await server.post('/api/import', { seed, colony })).status, 409)
  assert.equal((await run(server, 'harvest', 'harvest', rock)).colony.ore, 11)
})

test('deux actions simultanées ne peuvent dépenser le même minerai et le même alliage', async (t) => {
  const server = await start(':memory:')
  t.after(() => server.close())
  const { seed } = await (await server.get('/api/map')).json()
  assert.equal((await server.post('/api/import', {
    seed, colony: { ore: 10, alloy: 2, extractors: [], refineries: [] },
  })).status, 200)
  const results = await Promise.all([
    run(server, 'one', 'build-reinforced', rock),
    run(server, 'two', 'build-reinforced', rock2),
  ])
  assert.deepEqual(results.map(({ outcome }) => outcome).sort(), ['built', 'stock'])
  const { colony, revision } = await (await server.get('/api/colony')).json()
  assert.equal(colony.ore, 0)
  assert.equal(colony.alloy, 0)
  assert.equal(colony.extractors.length, 1)
  assert.equal(colony.extractors[0].reinforced, true)
  assert.equal(revision, 2)
})
