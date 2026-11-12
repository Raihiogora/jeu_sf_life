import { randomUUID } from 'node:crypto'
import { mkdir, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { backup, DatabaseSync } from 'node:sqlite'
import type { GameStore } from './game-store.ts'

const intervalMs = 15 * 60_000
const copiesToKeep = 3

export async function backUpIfChanged(path: string, version: number): Promise<boolean> {
  if (path === ':memory:' || version === 0) return false
  const directory = `${path}.backups`
  await mkdir(directory, { recursive: true })
  const copies = (await readdir(directory)).flatMap((name) => {
    const match = /^planetes-(\d+)\.sqlite$/.exec(name)
    return match ? [{ name, version: Number(match[1]) }] : []
  }).sort((a, b) => b.version - a.version)
  if (copies.some((copy) => copy.version === version)) return false

  const destination = join(directory, `planetes-${version}.sqlite`)
  const temporary = join(directory, `${randomUUID()}.tmp`)
  try {
    const source = new DatabaseSync(path, { readOnly: true, timeout: 5000 })
    try {
      await backup(source, temporary)
    } finally {
      source.close()
    }
    await rename(temporary, destination)
  } finally {
    await rm(temporary, { force: true })
  }

  const retained = [...copies, { name: `planetes-${version}.sqlite`, version }].sort((a, b) => b.version - a.version)
  await Promise.all(retained.slice(copiesToKeep).map(({ name }) => rm(join(directory, name), { force: true })))
  return true
}

export function scheduleBackups(path: string, store: GameStore): () => void {
  if (path === ':memory:') return () => {}
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    void Promise.resolve()
      .then(() => backUpIfChanged(path, store.changeVersion()))
      .catch((error: unknown) => console.error('Échec de la copie de secours SQLite.', error))
      .finally(() => { running = false })
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
