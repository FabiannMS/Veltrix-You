import express from 'express'
import cors from 'cors'
import path from 'path'
import { fileURLToPath } from 'url'
import authRoutes from './routes/auth'
import configRoutes from './routes/config'
import tunnelRoutes from './routes/tunnel'
import chatRoutes from './routes/chat'
import statsRoutes from './routes/stats'
import skillsRoutes from './routes/skills'
import combosRoutes from './routes/combos'
import communitySkillsRoutes from './routes/community-skills'
import chatsRoutes from './routes/chats'
import { initDb } from './prisma/client'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const app = express()
const PORT = Number(process.env.PORT) || 3000

app.use(cors())
app.use(express.json({ limit: '50mb' }))

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, db: 'sqlite-wasm', port: PORT })
})

app.use('/api/auth', authRoutes)
app.use('/api/config', configRoutes)
app.use('/api/skills', skillsRoutes)
app.use('/api/combos', combosRoutes)
app.use('/api/community-skills', communitySkillsRoutes)
app.use('/api/chats', chatsRoutes)
app.use('/api/tunnel', tunnelRoutes)
app.use('/api/chat', chatRoutes)
app.use('/api/stats', statsRoutes)

const distPath = path.resolve(__dirname, '../dist')
app.use(express.static(distPath))
app.get('/{*path}', (_req, res) => {
  res.sendFile(path.join(distPath, 'index.html'))
})

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  res.status(500).json({ error: err.message || 'Internal server error' })
})

initDb()
  .then(() => {
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Veltrix server running on http://0.0.0.0:${PORT}`)
    })
  })
  .catch((err) => {
    console.error('Failed to initialize SQLite database:', err)
    process.exit(1)
  })
