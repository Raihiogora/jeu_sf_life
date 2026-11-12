import { applyAction, newColony } from './colony.ts'
import type { Colony, ColonyAction } from './colony.ts'
import { defaultSeed } from './terrain.ts'

const databaseName = 'jeu-sf-life'
const storeName = 'colonies'
const slot = `surface-${defaultSeed}`

export function openColonySave(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(storeName)
    request.onerror = () => reject(request.error)
    request.onsuccess = () => {
      const database = request.result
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
    transaction.oncomplete = () => resolve((request.result as Colony | undefined) ?? newColony())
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
      const current = (request.result as Colony | undefined) ?? newColony()
      result = applyAction(current, action, Date.now())
      if (result.colony !== current) store.put(result.colony, slot)
    }
    transaction.onabort = () => reject(transaction.error)
    transaction.oncomplete = () => resolve(result)
  })
}
