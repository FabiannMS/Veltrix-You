import initSqlJs, { type Database, type SqlValue } from 'sql.js'
import { hashSync } from 'bcryptjs'
import { randomUUID } from 'crypto'
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'fs'
import { createRequire } from 'module'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const require = createRequire(import.meta.url)

// Resolve SQLite file path cleanly whether running via tsx (server/prisma) or bundled (dist-server)
function resolveDbPath(): string {
  if (process.env.DATABASE_PATH) {
    return path.resolve(process.env.DATABASE_PATH)
  }
  const direct = path.resolve(__dirname, 'dev.db')
  if (existsSync(direct) || path.basename(__dirname) === 'prisma') {
    return direct
  }
  return path.resolve(__dirname, '../server/prisma/dev.db')
}

export const DB_PATH = resolveDbPath()

const DEFAULT_PROVIDERS = [
  { id: 'openrouter', name: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1', selectedModel: 'openai/gpt-4o', isActive: false },
  { id: 'openai', name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', selectedModel: 'gpt-4o', isActive: false },
  { id: 'anthropic', name: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1', selectedModel: 'claude-3-5-sonnet-20241022', isActive: false },
  { id: 'google', name: 'Google Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', selectedModel: 'gemini-2.0-flash', isActive: false },
  { id: 'groq', name: 'Groq', baseUrl: 'https://api.groq.com/openai/v1', selectedModel: 'llama-3.3-70b-versatile', isActive: true },
]

const DEFAULT_SKILLS = [
  { id: 'web-search', name: 'Web Search', description: 'Enables real-time web search capabilities for up-to-date information', systemPrompt: 'You can search the web for current information when needed. Use web search to find recent data, news, and facts.', icon: 'Globe', enabled: false },
  { id: 'code-review', name: 'Code Review', description: 'Systematic code review with security analysis and best practices', systemPrompt: 'When reviewing code, check for security vulnerabilities, performance issues, and adherence to best practices. Provide actionable feedback.', icon: 'Code2', enabled: false },
  { id: 'debugging', name: 'Debugging', description: 'Structured debugging approach with root cause analysis', systemPrompt: 'Follow a systematic approach to debugging: reproduce the issue, isolate variables, check assumptions, and verify fixes.', icon: 'Bug', enabled: false },
  { id: 'creative', name: 'Creative Writing', description: 'Enhanced creative writing with vivid language and narrative structure', systemPrompt: 'Use vivid language, strong narrative structure, and creative techniques. Adapt tone and style to the requested format.', icon: 'Pen', enabled: false },
  { id: 'data-analysis', name: 'Data Analysis', description: 'Structured data analysis with statistical rigor', systemPrompt: 'Approach data analysis methodically: understand the data, clean and preprocess, apply appropriate statistical methods, and visualize results clearly.', icon: 'BarChart3', enabled: false },
]

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS "Config" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "password" TEXT NOT NULL,
  "tunnelUrl" TEXT NOT NULL DEFAULT '',
  "tunnelPort" INTEGER NOT NULL DEFAULT 3000,
  "cavemanMode" INTEGER NOT NULL DEFAULT 0,
  "cacheEnabled" INTEGER NOT NULL DEFAULT 0,
  "cacheTTL" INTEGER NOT NULL DEFAULT 300,
  "avatarUrl" TEXT NOT NULL DEFAULT '',
  "themeMode" TEXT NOT NULL DEFAULT 'dark',
  "themeAccent" TEXT NOT NULL DEFAULT 'indigo',
  "workingDir" TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS "Cache" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "response" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  "expiresAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "Provider" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "apiKey" TEXT NOT NULL DEFAULT '',
  "selectedModel" TEXT NOT NULL DEFAULT '',
  "baseUrl" TEXT NOT NULL,
  "isActive" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "Personality" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "systemPrompt" TEXT NOT NULL DEFAULT 'You are a helpful AI assistant.',
  "temperature" REAL NOT NULL DEFAULT 0.7,
  "maxTokens" INTEGER NOT NULL DEFAULT 4096,
  "topP" REAL NOT NULL DEFAULT 1.0,
  "frequencyPenalty" REAL NOT NULL DEFAULT 0.0,
  "activePreset" TEXT NOT NULL DEFAULT 'Default'
);

CREATE TABLE IF NOT EXISTS "Skill" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "systemPrompt" TEXT NOT NULL,
  "icon" TEXT NOT NULL DEFAULT 'Bot',
  "enabled" INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS "Combo" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "name" TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS "ComboItem" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "model" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "comboId" TEXT NOT NULL,
  FOREIGN KEY ("comboId") REFERENCES "Combo" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Chat" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "title" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  "updatedAt" INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS "Message" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "role" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "files" TEXT NOT NULL DEFAULT '[]',
  "chatId" TEXT NOT NULL,
  "createdAt" INTEGER NOT NULL,
  FOREIGN KEY ("chatId") REFERENCES "Chat" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "Session" (
  "token" TEXT NOT NULL PRIMARY KEY,
  "createdAt" INTEGER NOT NULL
);
`

let dbInstance: Database | null = null
let initPromise: Promise<Database> | null = null

function persist(db: Database): void {
  const dir = path.dirname(DB_PATH)
  if (!existsSync(dir)) mkdirSync(dir, { recursive: true })
  const data = Buffer.from(db.export())
  const tmpPath = `${DB_PATH}.tmp`
  writeFileSync(tmpPath, data)
  renameSync(tmpPath, DB_PATH)
}

function toDate(value: unknown): Date {
  if (value instanceof Date) return value
  if (typeof value === 'number') return new Date(value)
  if (typeof value === 'string') {
    const parsed = Number(value)
    return Number.isFinite(parsed) && /^\d+$/.test(value) ? new Date(parsed) : new Date(value)
  }
  return new Date()
}

function toBool(value: unknown): boolean {
  return value === true || value === 1 || value === '1'
}

function queryOne(db: Database, sql: string, params: SqlValue[] = []): Record<string, any> | null {
  const stmt = db.prepare(sql)
  try {
    stmt.bind(params)
    if (!stmt.step()) return null
    return stmt.getAsObject()
  } finally {
    stmt.free()
  }
}

function queryAll(db: Database, sql: string, params: SqlValue[] = []): Record<string, any>[] {
  const stmt = db.prepare(sql)
  const rows: Record<string, any>[] = []
  try {
    stmt.bind(params)
    while (stmt.step()) {
      rows.push(stmt.getAsObject())
    }
    return rows
  } finally {
    stmt.free()
  }
}

function runWrite(db: Database, sql: string, params: SqlValue[] = []): void {
  const stmt = db.prepare(sql)
  try {
    stmt.run(params)
  } finally {
    stmt.free()
  }
  persist(db)
}

function mapConfig(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    password: String(row.password),
    tunnelUrl: String(row.tunnelUrl ?? ''),
    tunnelPort: Number(row.tunnelPort ?? 3000),
    cavemanMode: toBool(row.cavemanMode),
    cacheEnabled: toBool(row.cacheEnabled),
    cacheTTL: Number(row.cacheTTL ?? 300),
    avatarUrl: String(row.avatarUrl ?? ''),
    themeMode: String(row.themeMode ?? 'dark'),
    themeAccent: String(row.themeAccent ?? 'indigo'),
    workingDir: String(row.workingDir ?? ''),
  }
}

function mapCache(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    response: String(row.response),
    model: String(row.model),
    createdAt: toDate(row.createdAt),
    expiresAt: toDate(row.expiresAt),
  }
}

function mapProvider(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    name: String(row.name),
    apiKey: String(row.apiKey ?? ''),
    selectedModel: String(row.selectedModel ?? ''),
    baseUrl: String(row.baseUrl),
    isActive: toBool(row.isActive),
  }
}

function mapPersonality(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    systemPrompt: String(row.systemPrompt ?? 'You are a helpful AI assistant.'),
    temperature: Number(row.temperature ?? 0.7),
    maxTokens: Number(row.maxTokens ?? 4096),
    topP: Number(row.topP ?? 1.0),
    frequencyPenalty: Number(row.frequencyPenalty ?? 0.0),
    activePreset: String(row.activePreset ?? 'Default'),
  }
}

function mapSkill(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    name: String(row.name),
    description: String(row.description ?? ''),
    systemPrompt: String(row.systemPrompt ?? ''),
    icon: String(row.icon ?? 'Bot'),
    enabled: toBool(row.enabled),
  }
}

function mapComboItem(row: Record<string, any>) {
  return {
    id: String(row.id),
    model: String(row.model),
    order: Number(row.order ?? 0),
    comboId: String(row.comboId),
  }
}

function mapChat(row: Record<string, any> | null) {
  if (!row) return null
  return {
    id: String(row.id),
    title: String(row.title),
    createdAt: toDate(row.createdAt),
    updatedAt: toDate(row.updatedAt),
  }
}

function mapMessage(row: Record<string, any>) {
  return {
    id: String(row.id),
    role: String(row.role),
    content: String(row.content),
    files: String(row.files ?? '[]'),
    chatId: String(row.chatId),
    createdAt: toDate(row.createdAt),
  }
}

function mapSession(row: Record<string, any> | null) {
  if (!row) return null
  return {
    token: String(row.token),
    createdAt: toDate(row.createdAt),
  }
}

function ensureDefaults(db: Database): boolean {
  let changed = false

  if (!queryOne(db, 'SELECT id FROM "Config" WHERE id = ?', ['main'])) {
    db.run(
      'INSERT INTO "Config" (id, password, tunnelUrl, tunnelPort, cavemanMode, cacheEnabled, cacheTTL, avatarUrl, themeMode, themeAccent, workingDir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ['main', hashSync('admin123', 10), '', Number(process.env.PORT) || 3000, 0, 0, 300, '', 'dark', 'indigo', '']
    )
    changed = true
  }

  for (const p of DEFAULT_PROVIDERS) {
    if (!queryOne(db, 'SELECT id FROM "Provider" WHERE id = ?', [p.id])) {
      db.run(
        'INSERT INTO "Provider" (id, name, apiKey, selectedModel, baseUrl, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [p.id, p.name, '', p.selectedModel, p.baseUrl, p.isActive ? 1 : 0]
      )
      changed = true
    }
  }

  if (!queryOne(db, 'SELECT id FROM "Personality" WHERE id = ?', ['main'])) {
    db.run(
      'INSERT INTO "Personality" (id, systemPrompt, temperature, maxTokens, topP, frequencyPenalty, activePreset) VALUES (?, ?, ?, ?, ?, ?, ?)',
      ['main', 'You are a helpful AI assistant.', 0.7, 4096, 1.0, 0.0, 'Default']
    )
    changed = true
  }

  for (const s of DEFAULT_SKILLS) {
    if (!queryOne(db, 'SELECT id FROM "Skill" WHERE id = ?', [s.id])) {
      db.run(
        'INSERT INTO "Skill" (id, name, description, systemPrompt, icon, enabled) VALUES (?, ?, ?, ?, ?, ?)',
        [s.id, s.name, s.description, s.systemPrompt, s.icon, s.enabled ? 1 : 0]
      )
      changed = true
    }
  }

  return changed
}

export async function initDb(): Promise<Database> {
  if (dbInstance) return dbInstance
  if (initPromise) return initPromise

  initPromise = (async () => {
    const wasmPath = require.resolve('sql.js/dist/sql-wasm.wasm')
    const SQL = await initSqlJs({
      locateFile: () => wasmPath,
    })

    let db: Database
    if (existsSync(DB_PATH)) {
      const fileBuffer = readFileSync(DB_PATH)
      db = new SQL.Database(fileBuffer)
    } else {
      db = new SQL.Database()
    }

    db.run(SCHEMA_SQL)
    const seeded = ensureDefaults(db)
    if (seeded || !existsSync(DB_PATH)) {
      persist(db)
    }

    dbInstance = db
    return db
  })()

  return initPromise
}

function getComboWithItems(db: Database, combo: Record<string, any> | null, include?: any) {
  if (!combo) return null
  const base = { id: String(combo.id), name: String(combo.name) }
  if (!include?.items) return base
  const dir = include.items?.orderBy?.order === 'desc' ? 'DESC' : 'ASC'
  const items = queryAll(db, `SELECT * FROM "ComboItem" WHERE comboId = ? ORDER BY "order" ${dir}`, [base.id]).map(mapComboItem)
  return { ...base, items }
}

function buildUpdateClause(data: Record<string, unknown>, allowed: string[]): { sql: string; values: SqlValue[] } {
  const sets: string[] = []
  const values: SqlValue[] = []
  for (const key of allowed) {
    if (data[key] === undefined) continue
    sets.push(`"${key}" = ?`)
    const val = data[key]
    if (typeof val === 'boolean') values.push(val ? 1 : 0)
    else if (val instanceof Date) values.push(val.getTime())
    else values.push(val as SqlValue)
  }
  return { sql: sets.join(', '), values }
}

const prisma = {
  config: {
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]))
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, [
        'password', 'tunnelUrl', 'tunnelPort', 'cavemanMode', 'cacheEnabled',
        'cacheTTL', 'avatarUrl', 'themeMode', 'themeAccent', 'workingDir',
      ])
      if (clause.sql) {
        runWrite(db, `UPDATE "Config" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id])
      }
      const updated = mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]))
      if (!updated) throw new Error('Config not found')
      return updated
    },
    async upsert({ where, create, update }: { where: { id: string }; create: Record<string, any>; update: Record<string, any> }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id])
      if (existing) {
        return prisma.config.update({ where, data: update })
      }
      runWrite(
        db,
        'INSERT INTO "Config" (id, password, tunnelUrl, tunnelPort, cavemanMode, cacheEnabled, cacheTTL, avatarUrl, themeMode, themeAccent, workingDir) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [
          create.id ?? where.id,
          create.password ?? hashSync('admin123', 10),
          create.tunnelUrl ?? '',
          Number(create.tunnelPort ?? (Number(process.env.PORT) || 3000)),
          create.cavemanMode ? 1 : 0,
          create.cacheEnabled ? 1 : 0,
          Number(create.cacheTTL ?? 300),
          create.avatarUrl ?? '',
          create.themeMode ?? 'dark',
          create.themeAccent ?? 'indigo',
          create.workingDir ?? '',
        ]
      )
      return mapConfig(queryOne(db, 'SELECT * FROM "Config" WHERE id = ?', [where.id]))!
    },
  },

  cache: {
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]))
    },
    async delete({ where }: { where: { id: string } }) {
      const db = await initDb()
      const existing = mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]))
      runWrite(db, 'DELETE FROM "Cache" WHERE id = ?', [where.id])
      return existing
    },
    async upsert({ where, create, update }: { where: { id: string }; create: Record<string, any>; update: Record<string, any> }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT id FROM "Cache" WHERE id = ?', [where.id])
      if (existing) {
        const exp = update.expiresAt instanceof Date ? update.expiresAt.getTime() : Number(update.expiresAt)
        runWrite(db, 'UPDATE "Cache" SET response = ?, model = ?, expiresAt = ? WHERE id = ?', [
          update.response, update.model, exp, where.id,
        ])
      } else {
        const now = create.createdAt instanceof Date ? create.createdAt.getTime() : Date.now()
        const exp = create.expiresAt instanceof Date ? create.expiresAt.getTime() : Number(create.expiresAt)
        runWrite(db, 'INSERT INTO "Cache" (id, response, model, createdAt, expiresAt) VALUES (?, ?, ?, ?, ?)', [
          create.id ?? where.id, create.response, create.model, now, exp,
        ])
      }
      return mapCache(queryOne(db, 'SELECT * FROM "Cache" WHERE id = ?', [where.id]))!
    },
  },

  provider: {
    async findMany() {
      const db = await initDb()
      return queryAll(db, 'SELECT * FROM "Provider"').map((r) => mapProvider(r)!)
    },
    async findFirst({ where }: { where?: { isActive?: boolean } } = {}) {
      const db = await initDb()
      if (where?.isActive !== undefined) {
        return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE isActive = ? LIMIT 1', [where.isActive ? 1 : 0]))
      }
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" LIMIT 1'))
    },
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [where.id]))
    },
    async create({ data }: { data: Record<string, any> }) {
      const db = await initDb()
      runWrite(
        db,
        'INSERT INTO "Provider" (id, name, apiKey, selectedModel, baseUrl, isActive) VALUES (?, ?, ?, ?, ?, ?)',
        [data.id, data.name, data.apiKey ?? '', data.selectedModel ?? '', data.baseUrl, data.isActive ? 1 : 0]
      )
      return mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [data.id]))!
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, ['name', 'apiKey', 'selectedModel', 'baseUrl', 'isActive'])
      if (clause.sql) {
        runWrite(db, `UPDATE "Provider" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id])
      }
      const updated = mapProvider(queryOne(db, 'SELECT * FROM "Provider" WHERE id = ?', [where.id]))
      if (!updated) throw new Error('Provider not found')
      return updated
    },
    async updateMany({ where, data }: { where?: { isActive?: boolean; id?: { not?: string } }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, ['name', 'apiKey', 'selectedModel', 'baseUrl', 'isActive'])
      if (!clause.sql) return { count: 0 }
      const conds: string[] = []
      const params: SqlValue[] = [...clause.values]
      if (where?.isActive !== undefined) {
        conds.push('isActive = ?')
        params.push(where.isActive ? 1 : 0)
      }
      if (where?.id?.not !== undefined) {
        conds.push('id != ?')
        params.push(where.id.not)
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
      runWrite(db, `UPDATE "Provider" SET ${clause.sql} ${whereSql}`, params)
      return { count: db.getRowsModified() }
    },
    async upsert({ where, create, update }: { where: { id: string }; create: Record<string, any>; update: Record<string, any> }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT id FROM "Provider" WHERE id = ?', [where.id])
      if (existing) return prisma.provider.update({ where, data: update })
      return prisma.provider.create({ data: { ...create, id: create.id ?? where.id } })
    },
  },

  personality: {
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]))
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, ['systemPrompt', 'temperature', 'maxTokens', 'topP', 'frequencyPenalty', 'activePreset'])
      if (clause.sql) {
        runWrite(db, `UPDATE "Personality" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id])
      }
      const updated = mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]))
      if (!updated) throw new Error('Personality not found')
      return updated
    },
    async upsert({ where, create, update }: { where: { id: string }; create: Record<string, any>; update: Record<string, any> }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT id FROM "Personality" WHERE id = ?', [where.id])
      if (existing) return prisma.personality.update({ where, data: update })
      runWrite(
        db,
        'INSERT INTO "Personality" (id, systemPrompt, temperature, maxTokens, topP, frequencyPenalty, activePreset) VALUES (?, ?, ?, ?, ?, ?, ?)',
        [
          create.id ?? where.id,
          create.systemPrompt ?? 'You are a helpful AI assistant.',
          Number(create.temperature ?? 0.7),
          Number(create.maxTokens ?? 4096),
          Number(create.topP ?? 1.0),
          Number(create.frequencyPenalty ?? 0.0),
          create.activePreset ?? 'Default',
        ]
      )
      return mapPersonality(queryOne(db, 'SELECT * FROM "Personality" WHERE id = ?', [where.id]))!
    },
  },

  skill: {
    async findMany({ where, orderBy }: { where?: { enabled?: boolean }; orderBy?: { name?: 'asc' | 'desc' } } = {}) {
      const db = await initDb()
      const conds: string[] = []
      const params: SqlValue[] = []
      if (where?.enabled !== undefined) {
        conds.push('enabled = ?')
        params.push(where.enabled ? 1 : 0)
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
      const orderSql = orderBy?.name ? `ORDER BY name ${orderBy.name === 'desc' ? 'DESC' : 'ASC'}` : ''
      return queryAll(db, `SELECT * FROM "Skill" ${whereSql} ${orderSql}`, params).map((r) => mapSkill(r)!)
    },
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [where.id]))
    },
    async create({ data }: { data: Record<string, any> }) {
      const db = await initDb()
      runWrite(
        db,
        'INSERT INTO "Skill" (id, name, description, systemPrompt, icon, enabled) VALUES (?, ?, ?, ?, ?, ?)',
        [data.id, data.name, data.description ?? '', data.systemPrompt ?? '', data.icon ?? 'Bot', data.enabled ? 1 : 0]
      )
      return mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [data.id]))!
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, ['name', 'description', 'systemPrompt', 'icon', 'enabled'])
      if (clause.sql) {
        runWrite(db, `UPDATE "Skill" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id])
      }
      const updated = mapSkill(queryOne(db, 'SELECT * FROM "Skill" WHERE id = ?', [where.id]))
      if (!updated) throw new Error('Skill not found')
      return updated
    },
    async upsert({ where, create, update }: { where: { id: string }; create: Record<string, any>; update: Record<string, any> }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT id FROM "Skill" WHERE id = ?', [where.id])
      if (existing) return prisma.skill.update({ where, data: update })
      return prisma.skill.create({ data: { ...create, id: create.id ?? where.id } })
    },
  },

  combo: {
    async findMany({ include, orderBy }: { include?: any; orderBy?: { name?: 'asc' | 'desc' } } = {}) {
      const db = await initDb()
      const orderSql = orderBy?.name ? `ORDER BY name ${orderBy.name === 'desc' ? 'DESC' : 'ASC'}` : ''
      return queryAll(db, `SELECT * FROM "Combo" ${orderSql}`).map((c) => getComboWithItems(db, c, include)!)
    },
    async findUnique({ where, include }: { where: { id: string }; include?: any }) {
      const db = await initDb()
      return getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id]), include)
    },
    async create({ data, include }: { data: { id: string; name: string }; include?: any }) {
      const db = await initDb()
      runWrite(db, 'INSERT INTO "Combo" (id, name) VALUES (?, ?)', [data.id, data.name])
      return getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [data.id]), include)!
    },
    async update({ where, data, include }: { where: { id: string }; data: { name?: string }; include?: any }) {
      const db = await initDb()
      if (data.name !== undefined) {
        runWrite(db, 'UPDATE "Combo" SET name = ? WHERE id = ?', [data.name, where.id])
      }
      const updated = getComboWithItems(db, queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id]), include)
      if (!updated) throw new Error('Combo not found')
      return updated
    },
    async delete({ where }: { where: { id: string } }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT * FROM "Combo" WHERE id = ?', [where.id])
      runWrite(db, 'DELETE FROM "ComboItem" WHERE comboId = ?', [where.id])
      runWrite(db, 'DELETE FROM "Combo" WHERE id = ?', [where.id])
      return existing ? { id: String(existing.id), name: String(existing.name) } : null
    },
  },

  comboItem: {
    async count({ where }: { where?: { comboId?: string } } = {}) {
      const db = await initDb()
      const row = where?.comboId
        ? queryOne(db, 'SELECT COUNT(*) AS cnt FROM "ComboItem" WHERE comboId = ?', [where.comboId])
        : queryOne(db, 'SELECT COUNT(*) AS cnt FROM "ComboItem"')
      return Number(row?.cnt ?? 0)
    },
    async create({ data }: { data: { id?: string; model: string; order?: number; comboId: string } }) {
      const db = await initDb()
      const id = data.id ?? randomUUID()
      runWrite(db, 'INSERT INTO "ComboItem" (id, model, "order", comboId) VALUES (?, ?, ?, ?)', [
        id, data.model, Number(data.order ?? 0), data.comboId,
      ])
      return mapComboItem(queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [id])!)
    },
    async update({ where, data }: { where: { id: string }; data: Record<string, unknown> }) {
      const db = await initDb()
      const clause = buildUpdateClause(data, ['model', 'order'])
      if (clause.sql) {
        runWrite(db, `UPDATE "ComboItem" SET ${clause.sql} WHERE id = ?`, [...clause.values, where.id])
      }
      const updated = queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [where.id])
      if (!updated) throw new Error('ComboItem not found')
      return mapComboItem(updated)
    },
    async delete({ where }: { where: { id: string } }) {
      const db = await initDb()
      const existing = queryOne(db, 'SELECT * FROM "ComboItem" WHERE id = ?', [where.id])
      runWrite(db, 'DELETE FROM "ComboItem" WHERE id = ?', [where.id])
      return existing ? mapComboItem(existing) : null
    },
  },

  chat: {
    async findMany({ orderBy }: { orderBy?: { updatedAt?: 'asc' | 'desc' }; select?: Record<string, boolean> } = {}) {
      const db = await initDb()
      const dir = orderBy?.updatedAt === 'asc' ? 'ASC' : 'DESC'
      return queryAll(db, `SELECT * FROM "Chat" ORDER BY updatedAt ${dir}`).map((r) => mapChat(r)!)
    },
    async findUnique({ where }: { where: { id: string } }) {
      const db = await initDb()
      return mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]))
    },
    async create({ data }: { data: { id?: string; title?: string } }) {
      const db = await initDb()
      const id = data.id ?? randomUUID()
      const now = Date.now()
      runWrite(db, 'INSERT INTO "Chat" (id, title, createdAt, updatedAt) VALUES (?, ?, ?, ?)', [
        id, data.title || 'New Chat', now, now,
      ])
      return mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [id]))!
    },
    async update({ where, data }: { where: { id: string }; data: { title?: string } }) {
      const db = await initDb()
      const now = Date.now()
      if (data.title !== undefined) {
        runWrite(db, 'UPDATE "Chat" SET title = ?, updatedAt = ? WHERE id = ?', [data.title, now, where.id])
      } else {
        runWrite(db, 'UPDATE "Chat" SET updatedAt = ? WHERE id = ?', [now, where.id])
      }
      const updated = mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]))
      if (!updated) throw new Error('Chat not found')
      return updated
    },
    async delete({ where }: { where: { id: string } }) {
      const db = await initDb()
      const existing = mapChat(queryOne(db, 'SELECT * FROM "Chat" WHERE id = ?', [where.id]))
      runWrite(db, 'DELETE FROM "Message" WHERE chatId = ?', [where.id])
      runWrite(db, 'DELETE FROM "Chat" WHERE id = ?', [where.id])
      return existing
    },
  },

  message: {
    async findMany({ where, orderBy }: { where?: { chatId?: string }; orderBy?: { createdAt?: 'asc' | 'desc' } } = {}) {
      const db = await initDb()
      const conds: string[] = []
      const params: SqlValue[] = []
      if (where?.chatId) {
        conds.push('chatId = ?')
        params.push(where.chatId)
      }
      const whereSql = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
      const dir = orderBy?.createdAt === 'desc' ? 'DESC' : 'ASC'
      return queryAll(db, `SELECT * FROM "Message" ${whereSql} ORDER BY createdAt ${dir}`, params).map(mapMessage)
    },
    async create({ data }: { data: { id?: string; role: string; content: string; files?: string; chatId: string } }) {
      const db = await initDb()
      const id = data.id ?? randomUUID()
      const now = Date.now()
      runWrite(
        db,
        'INSERT INTO "Message" (id, role, content, files, chatId, createdAt) VALUES (?, ?, ?, ?, ?, ?)',
        [id, data.role, data.content, data.files ?? '[]', data.chatId, now]
      )
      runWrite(db, 'UPDATE "Chat" SET updatedAt = ? WHERE id = ?', [now, data.chatId])
      return mapMessage(queryOne(db, 'SELECT * FROM "Message" WHERE id = ?', [id])!)
    },
  },

  session: {
    async findUnique({ where }: { where: { token: string } }) {
      const db = await initDb()
      return mapSession(queryOne(db, 'SELECT * FROM "Session" WHERE token = ?', [where.token]))
    },
    async create({ data }: { data: { token: string } }) {
      const db = await initDb()
      const now = Date.now()
      runWrite(db, 'INSERT INTO "Session" (token, createdAt) VALUES (?, ?)', [data.token, now])
      return mapSession(queryOne(db, 'SELECT * FROM "Session" WHERE token = ?', [data.token]))!
    },
    async deleteMany({ where }: { where?: { token?: string } } = {}) {
      const db = await initDb()
      if (where?.token) {
        runWrite(db, 'DELETE FROM "Session" WHERE token = ?', [where.token])
        return { count: db.getRowsModified() }
      }
      runWrite(db, 'DELETE FROM "Session"')
      return { count: db.getRowsModified() }
    },
  },

  async $disconnect() {
    if (dbInstance) {
      persist(dbInstance)
      dbInstance.close()
      dbInstance = null
      initPromise = null
    }
  },
}

export default prisma
