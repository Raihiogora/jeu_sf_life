import type { ColonyAction } from './colony.ts'
import type { ActionResponse, ColonySnapshot, SurfaceMap } from './game-api.ts'

async function decode<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json() as { error?: string }
    throw new Error(result.error ?? `Erreur du serveur (${response.status}).`)
  }
  return await response.json() as T
}

export async function loadSurface(): Promise<SurfaceMap> {
  return decode(await fetch('/api/map'))
}

export async function readColony(): Promise<ColonySnapshot> {
  return decode(await fetch('/api/colony'))
}

function post(path: string, data: unknown): Promise<Response> {
  return fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  })
}

export async function saveAction(action: ColonyAction): Promise<ActionResponse> {
  const command = { id: crypto.randomUUID(), action }
  // The server remembers the command, so a lost response can be retried with the same ID.
  const response = await post('/api/actions', command).catch(() => post('/api/actions', command))
  return decode(response)
}

export async function importColony(seed: number, colony: unknown): Promise<ColonySnapshot> {
  return decode(await post('/api/import', { seed, colony }))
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
