import { applyAction, newColony } from './colony.ts'
import type { Colony, ColonyAction } from './colony.ts'
import { defaultSeed } from './terrain.ts'

const databaseName = 'jeu-sf-life'
const storeName = 'colonies'
const slot = `surface-${defaultSeed}`

type StoredColony = Pick<Colony, 'ore' | 'extractors'> & Partial<Pick<Colony, 'alloy' | 'refineries'>>

function restoreColony(stored: StoredColony | undefined): Colony {
  if (!stored) return newColony()
  return { ...stored, alloy: stored.alloy ?? 0, refineries: stored.refineries ?? [] }
}

export function openColonySave(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    // Older clients must not harvest reinforced extractors at the old production rate.
    const request = indexedDB.open(databaseName, 3)
    let blocked = false
    request.onupgradeneeded = (event) => {
      if (event.oldVersion === 0) request.result.createObjectStore(storeName)
    }
    request.onblocked = () => {
      blocked = true
      reject(new Error('La sauvegarde est ouverte dans un autre onglet.'))
    }
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
      if (blocked) {
        database.close()
        return
      }
      database.onversionchange = () => database.close()
      resolve(database)
    }
  })
}

export function readColony(database: IDBDatabase): Promise<Colony> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName)
    const request = transaction.objectStore(storeName).get(slot)
    transaction.onabort = () => reject(transaction.error)
    transaction.oncomplete = () => resolve(restoreColony(request.result as StoredColony | undefined))
  })
}

export function saveAction(database: IDBDatabase, action: ColonyAction): Promise<ReturnType<typeof applyAction>> {
  return new Promise((resolve, reject) => {
    // The transaction keeps the balance and the buildings consistent across browser tabs.
    const transaction = database.transaction(storeName, 'readwrite')
    const store = transaction.objectStore(storeName)
    const request = store.get(slot)
    let result: ReturnType<typeof applyAction>

    request.onsuccess = () => {
      const current = restoreColony(request.result as StoredColony | undefined)
      result = applyAction(current, action, Date.now())
      if (result.colony !== current) store.put(result.colony, slot)
    }
    transaction.onabort = () => reject(transaction.error)
    transaction.oncomplete = () => resolve(result)
  })
}
