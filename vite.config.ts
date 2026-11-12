import { defineConfig } from 'vite'
import { databasePath } from './server/config.ts'
import { apiPath, createGameApi } from './server/game-http.ts'
import { openGameStore } from './server/game-store.ts'

export default defineConfig({
  server: { host: '127.0.0.1' },
  plugins: [{
    name: 'jeu-sf-life-api',
    configureServer(server) {
      const store = openGameStore(databasePath())
      const api = createGameApi(store)
      server.middlewares.use((request, response, next) => {
        const path = apiPath(request.url)
        if (path) void api(request, response, path)
        else next()
      })
      server.httpServer?.once('close', () => store.close())
    },
  }],
})
