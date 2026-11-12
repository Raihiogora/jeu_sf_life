import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Colony, ColonyAction, Extractor, Refinery } from '../src/colony.ts'
import { cellKey } from '../src/game-api.ts'
import type { ActionRequest } from '../src/game-api.ts'
import type { Axial } from '../src/hex.ts'
import { GameConflict } from './game-store.ts'
import type { GameStore } from './game-store.ts'

const maxJsonBytes = 256 * 1024
const actionKinds = new Set<string>(['build', 'build-reinforced', 'harvest', 'refine', 'collect'])

class HttpError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isCounter(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function parseCell(value: unknown): Axial {
  if (!isRecord(value) || typeof value.q !== 'number' || typeof value.r !== 'number'
    || !Number.isSafeInteger(value.q) || !Number.isSafeInteger(value.r)) {
    throw new HttpError(400, 'Coordonnées axiales invalides.')
  }
  return { q: value.q, r: value.r }
}

function parseCommand(value: unknown): ActionRequest {
  if (!isRecord(value) || typeof value.id !== 'string' || !/^[\w-]{1,80}$/.test(value.id)
    || !isRecord(value.action) || typeof value.action.kind !== 'string' || !actionKinds.has(value.action.kind)) {
    throw new HttpError(400, 'Action de jeu invalide.')
  }
  return { id: value.id, action: { kind: value.action.kind as ColonyAction['kind'], cell: parseCell(value.action.cell) } }
}

function parseLegacy(value: unknown, store: GameStore): Colony {
  if (!isRecord(value) || value.seed !== store.map.seed || !isRecord(value.colony)) {
    throw new HttpError(400, 'La sauvegarde ne correspond pas à la graine de cette carte.')
  }
  const { ore, alloy = 0, extractors, refineries = [] } = value.colony
  if (!isCounter(ore) || !isCounter(alloy) || !Array.isArray(extractors) || !Array.isArray(refineries)
    || extractors.length + refineries.length > store.map.cells.length) {
    throw new HttpError(400, 'Sauvegarde locale invalide.')
  }

  const used = new Set<string>()
  function readBuilding(value: unknown, terrain: 'rock' | 'plain'): Record<string, unknown> & { cell: Axial } {
    if (!isRecord(value)) throw new HttpError(400, 'Bâtiment invalide.')
    const cell = parseCell(value.cell)
    const key = cellKey(cell)
    if (used.has(key) || store.terrainLookup(cell) !== terrain) {
      throw new HttpError(400, 'La sauvegarde contient un bâtiment mal placé.')
    }
    used.add(key)
    return { ...value, cell }
  }

  const savedExtractors = extractors.map((value): Extractor => {
    const { cell, productionSince, reinforced } = readBuilding(value, 'rock')
    if (!isCounter(productionSince) || (reinforced !== undefined && reinforced !== true)) {
      throw new HttpError(400, 'Production d’extracteur invalide.')
    }
    return reinforced ? { cell, productionSince, reinforced } : { cell, productionSince }
  })
  const savedRefineries = refineries.map((value): Refinery => {
    const { cell, readyAt } = readBuilding(value, 'plain')
    if (readyAt === undefined) return { cell }
    if (!isCounter(readyAt)) throw new HttpError(400, 'Lot de raffinage invalide.')
    return { cell, readyAt }
  })
  return { ore, alloy, extractors: savedExtractors, refineries: savedRefineries }
}

async function readJson(request: IncomingMessage): Promise<unknown> {
  const type = request.headers['content-type']?.split(';', 1)[0].trim().toLowerCase()
  if (type !== 'application/json') throw new HttpError(415, 'Le corps de la requête doit être en JSON.')
  const origin = request.headers.origin
  if (origin && origin !== `http://${request.headers.host}` && origin !== `https://${request.headers.host}`) {
    throw new HttpError(403, 'Origine de la requête non autorisée.')
  }

  let size = 0
  const chunks: Buffer[] = []
  for await (const chunk of request) {
    const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    size += bytes.length
    if (size <= maxJsonBytes) chunks.push(bytes)
  }
  if (size > maxJsonBytes) throw new HttpError(413, 'La requête est trop volumineuse.')
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, 'JSON invalide.')
  }
}

function sendJson(response: ServerResponse, status: number, value: unknown): void {
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  response.end(JSON.stringify(value))
}

export function apiPath(url: string | undefined): string | undefined {
  const path = url?.split('?', 1)[0]
  return path === '/api' || path?.startsWith('/api/') ? path : undefined
}

export function createGameApi(store: GameStore) {
  return async (request: IncomingMessage, response: ServerResponse, path: string): Promise<void> => {
    try {
      if (!/^(?:127\.0\.0\.1|localhost)(?::\d+)?$/i.test(request.headers.host ?? '')) {
        throw new HttpError(403, 'Adresse du serveur non autorisée.')
      }
      if (request.method === 'GET' && path === '/api/map') {
        sendJson(response, 200, store.map)
      } else if (request.method === 'GET' && path === '/api/colony') {
        sendJson(response, 200, store.read())
      } else if (request.method === 'POST' && path === '/api/actions') {
        sendJson(response, 200, store.run(parseCommand(await readJson(request))))
      } else if (request.method === 'POST' && path === '/api/import') {
        sendJson(response, 200, store.importColony(parseLegacy(await readJson(request), store)))
      } else {
        const allowed = path === '/api/map' || path === '/api/colony' ? 'GET'
          : path === '/api/actions' || path === '/api/import' ? 'POST' : undefined
        if (allowed) response.setHeader('Allow', allowed)
        sendJson(response, allowed ? 405 : 404, { error: allowed ? 'Méthode non autorisée.' : 'Route inconnue.' })
      }
    } catch (error) {
      if (response.destroyed) return
      if (error instanceof HttpError || error instanceof GameConflict) {
        sendJson(response, error instanceof HttpError ? error.status : 409, { error: error.message })
      } else {
        console.error(error)
        sendJson(response, 500, { error: 'La sauvegarde SQLite est indisponible.' })
      }
    }
  }
}
