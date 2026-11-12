import { readFile, stat } from 'node:fs/promises'
import { createServer } from 'node:http'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, resolve } from 'node:path'
import { scheduleBackups } from './backups.ts'
import { databasePath } from './config.ts'
import { apiPath, createGameApi } from './game-http.ts'
import { openGameStore } from './game-store.ts'

const dist = resolve('dist')
const port = Number(process.env.PORT ?? 4173)
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Le port du serveur est invalide.')
await stat(resolve(dist, 'index.html')).catch(() => {
  throw new Error('Lancez npm run build avant npm start.')
})

const path = databasePath()
const store = openGameStore(path)
const stopBackups = scheduleBackups(path, store)
const api = createGameApi(store)
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
}

async function serveClient(request: IncomingMessage, response: ServerResponse): Promise<void> {
  const path = request.url?.split('?', 1)[0]
  const asset = path === '/' ? 'index.html' : path?.match(/^\/(assets\/[\w.-]+\.(?:css|js))$/)?.[1]
  if (!asset || (request.method !== 'GET' && request.method !== 'HEAD')) {
    response.writeHead(404).end()
    return
  }
  try {
    const contents = await readFile(resolve(dist, asset))
    response.writeHead(200, {
      'Content-Type': types[extname(asset)],
      'Content-Length': contents.length,
      'Cache-Control': asset === 'index.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    }).end(request.method === 'HEAD' ? undefined : contents)
  } catch (error) {
    const missing = (error as NodeJS.ErrnoException).code === 'ENOENT'
    if (!missing) console.error(error)
    response.writeHead(missing ? 404 : 500).end()
  }
}

const server = createServer((request, response) => {
  const path = apiPath(request.url)
  if (path) void api(request, response, path)
  else void serveClient(request, response)
})
server.once('close', () => {
  stopBackups()
  store.close()
})
server.listen(port, '127.0.0.1', () => console.log(`Jeu SF Life · http://127.0.0.1:${port}/`))
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => server.close())
}
