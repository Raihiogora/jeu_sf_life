import { defineConfig } from 'vite'
import { scheduleBackups } from './server/backups.ts'
import { databasePath } from './server/config.ts'
import { apiPath, createGameApi } from './server/game-http.ts'
import { openGameStore } from './server/game-store.ts'

export default defineConfig({
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'jeu-sf-life-api',
    configureServer(server) {
      const path = databasePath()
      const store = openGameStore(path)
      const stopBackups = scheduleBackups(path, store)
      const api = createGameApi(store)
      server.middlewares.use((request, response, next) => {
        const path = apiPath(request.url)
        if (path) void api(request, response, path)
        else next()
      })
      server.httpServer?.once('close', () => {
        stopBackups()
        store.close()
      })
    },
  }],
})
