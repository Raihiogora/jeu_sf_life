import type { ColonyAction } from './colony.ts'
import type { ActionResponse, ColonySnapshot, PlanetSummary, SurfaceMap } from './game-api.ts'

async function decode<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json() as { error?: string }
    throw new Error(result.error ?? `Erreur du serveur (${response.status}).`)
  }
  return await response.json() as T
}

export async function listPlanets(): Promise<PlanetSummary[]> {
  return decode(await fetch('/api/planets'))
}

export async function createPlanet(name: string, legacy?: { seed: number; colony: unknown }): Promise<PlanetSummary> {
  return decode(await post('/api/planets', { name, legacy }))
}

export async function loadSurface(id: number): Promise<SurfaceMap> {
  return decode(await fetch(`/api/planets/${id}/map`))
}

export async function readColony(id: number): Promise<ColonySnapshot> {
  return decode(await fetch(`/api/planets/${id}/colony`))
}

function post(path: string, data: unknown, keepalive = false): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    keepalive,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function saveAction(id: number, action: ColonyAction): Promise<ActionResponse> {
  const command = { id: crypto.randomUUID(), action }
  // The server remembers the command, so a lost response can be retried with the same ID.
  const path = `/api/planets/${id}/actions`
  const response = await post(path, command, true).catch(() => post(path, command, true))
  return decode(response)
}

export async function importColony(id: number, seed: number, colony: unknown): Promise<ColonySnapshot> {
  return decode(await post(`/api/planets/${id}/import`, { seed, colony }))
}

export function readLegacyColony(seed: number): Promise<unknown> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('jeu-sf-life')
    let missing = false
    open.onupgradeneeded = () => {
      missing = true
      open.transaction?.abort()
    }
    open.onerror = () => missing ? resolve(undefined) : reject(open.error)
    open.onsuccess = () => {
      const database = open.result
      if (!database.objectStoreNames.contains('colonies')) {
        database.close()
        resolve(undefined)
        return
      }
      const transaction = database.transaction('colonies')
      const read = transaction.objectStore('colonies').get(`surface-${seed}`)
      transaction.oncomplete = () => {
        database.close()
        resolve(read.result)
      }
      transaction.onabort = () => {
        database.close()
        reject(transaction.error)
      }
    }
  })
}
