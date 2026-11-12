import { resolve } from 'node:path'

export function databasePath(): string {
  const path = process.env.GAME_DB_PATH ?? 'data/jeu-sf-life.sqlite'
  return path === ':memory:' ? path : resolve(path)
}
