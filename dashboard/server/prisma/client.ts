import { PrismaClient } from '@prisma/client'
import { hashSync } from 'bcryptjs'
import { randomUUID } from 'crypto'
import { existsSync } from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

function createInMemoryPrisma() {
  let configData = {
    id: 'main',
    password: hashSync('admin123', 10),
    tunnelUrl: '',
    tunnelPort: 3000,
    cavemanMode: false,
    cacheEnabled: false,
    cacheTTL: 300,
    avatarUrl: '',
    themeMode: 'dark',
    themeAccent: 'indigo',
    workingDir: '',
  }

  let personalityData = {
    id: 'main',
    systemPrompt: 'You are a helpful AI assistant.',
    temperature: 0.7,
    maxTokens: 4096,
    topP: 1.0,
    frequencyPenalty: 0.0,
    activePreset: 'Default',
  }

  const providers = new Map<string, any>([
    ['openrouter', { id: 'openrouter', name: 'OpenRouter', apiKey: '', selectedModel: 'openai/gpt-4o', baseUrl: 'https://openrouter.ai/api/v1', isActive: false }],
    ['openai', { id: 'openai', name: 'OpenAI', apiKey: '', selectedModel: 'gpt-4o', baseUrl: 'https://api.openai.com/v1', isActive: false }],
    ['anthropic', { id: 'anthropic', name: 'Anthropic', apiKey: '', selectedModel: 'claude-3-5-sonnet-20241022', baseUrl: 'https://api.anthropic.com/v1', isActive: false }],
    ['google', { id: 'google', name: 'Google Gemini', apiKey: '', selectedModel: 'gemini-2.0-flash', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', isActive: false }],
    ['groq', { id: 'groq', name: 'Groq', apiKey: '', selectedModel: 'llama-3.3-70b-versatile', baseUrl: 'https://api.groq.com/openai/v1', isActive: true }],
  ])

  const skills = new Map<string, any>([
    ['web-search', { id: 'web-search', name: 'Web Search', description: 'Enables real-time web search capabilities for up-to-date information', systemPrompt: 'You can search the web for current information when needed. Use web search to find recent data, news, and facts.', icon: 'Globe', enabled: false }],
    ['code-review', { id: 'code-review', name: 'Code Review', description: 'Systematic code review with security analysis and best practices', systemPrompt: 'When reviewing code, check for security vulnerabilities, performance issues, and adherence to best practices. Provide actionable feedback.', icon: 'Code2', enabled: false }],
    ['debugging', { id: 'debugging', name: 'Debugging', description: 'Structured debugging approach with root cause analysis', systemPrompt: 'Follow a systematic approach to debugging: reproduce the issue, isolate variables, check assumptions, and verify fixes.', icon: 'Bug', enabled: false }],
    ['creative', { id: 'creative', name: 'Creative Writing', description: 'Enhanced creative writing with vivid language and narrative structure', systemPrompt: 'Use vivid language, strong narrative structure, and creative techniques. Adapt tone and style to the requested format.', icon: 'Pen', enabled: false }],
    ['data-analysis', { id: 'data-analysis', name: 'Data Analysis', description: 'Structured data analysis with statistical rigor', systemPrompt: 'Approach data analysis methodically: understand the data, clean and preprocess, apply appropriate statistical methods, and visualize results clearly.', icon: 'BarChart3', enabled: false }],
  ])

  const cache = new Map<string, any>()
  const combos = new Map<string, any>()
  const comboItems = new Map<string, any>()
  const chats = new Map<string, any>()
  const messages = new Map<string, any>()
  const sessions = new Map<string, any>()

  const getComboWithItems = (combo: any, includeItems?: boolean) => {
    if (!combo) return null
    if (!includeItems) return { ...combo }
    const items = Array.from(comboItems.values())
      .filter((i) => i.comboId === combo.id)
      .sort((a, b) => a.order - b.order)
    return { ...combo, items }
  }

  return {
    config: {
      findUnique: async ({ where }: any) => (where?.id === configData.id ? { ...configData } : null),
      update: async ({ data }: any) => {
        configData = { ...configData, ...data }
        return { ...configData }
      },
      upsert: async ({ create, update }: any) => {
        configData = { ...configData, ...create, ...update }
        return { ...configData }
      },
    },
    personality: {
      findUnique: async ({ where }: any) => (where?.id === personalityData.id ? { ...personalityData } : null),
      update: async ({ data }: any) => {
        personalityData = { ...personalityData, ...data }
        return { ...personalityData }
      },
      upsert: async ({ create, update }: any) => {
        personalityData = { ...personalityData, ...create, ...update }
        return { ...personalityData }
      },
    },
    provider: {
      findMany: async () => Array.from(providers.values()).map((p) => ({ ...p })),
      findFirst: async ({ where }: any = {}) => {
        for (const p of providers.values()) {
          if (where?.isActive !== undefined && p.isActive !== where.isActive) continue
          return { ...p }
        }
        return null
      },
      findUnique: async ({ where }: any) => (providers.has(where?.id) ? { ...providers.get(where.id) } : null),
      create: async ({ data }: any) => {
        const record = { apiKey: '', selectedModel: '', isActive: false, ...data }
        providers.set(record.id, record)
        return { ...record }
      },
      update: async ({ where, data }: any) => {
        const existing = providers.get(where?.id)
        if (!existing) throw new Error('Provider not found')
        const updated = { ...existing, ...data }
        providers.set(updated.id, updated)
        return { ...updated }
      },
      updateMany: async ({ where, data }: any) => {
        let count = 0
        for (const [id, p] of providers.entries()) {
          if (where?.isActive !== undefined && p.isActive !== where.isActive) continue
          if (where?.id?.not !== undefined && id === where.id.not) continue
          providers.set(id, { ...p, ...data })
          count++
        }
        return { count }
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = providers.get(where?.id)
        const record = existing ? { ...existing, ...update } : { apiKey: '', selectedModel: '', isActive: false, ...create }
        providers.set(record.id, record)
        return { ...record }
      },
    },
    skill: {
      findMany: async ({ where, orderBy }: any = {}) => {
        let list = Array.from(skills.values())
        if (where?.enabled !== undefined) list = list.filter((s) => s.enabled === where.enabled)
        if (orderBy?.name === 'asc') list.sort((a, b) => a.name.localeCompare(b.name))
        return list.map((s) => ({ ...s }))
      },
      findUnique: async ({ where }: any) => (skills.has(where?.id) ? { ...skills.get(where.id) } : null),
      create: async ({ data }: any) => {
        const record = { description: '', systemPrompt: '', icon: 'Bot', enabled: false, ...data }
        skills.set(record.id, record)
        return { ...record }
      },
      update: async ({ where, data }: any) => {
        const existing = skills.get(where?.id)
        if (!existing) throw new Error('Skill not found')
        const updated = { ...existing, ...data }
        skills.set(updated.id, updated)
        return { ...updated }
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = skills.get(where?.id)
        const record = existing ? { ...existing, ...update } : { description: '', systemPrompt: '', icon: 'Bot', enabled: false, ...create }
        skills.set(record.id, record)
        return { ...record }
      },
    },
    cache: {
      findUnique: async ({ where }: any) => (cache.has(where?.id) ? { ...cache.get(where.id) } : null),
      delete: async ({ where }: any) => {
        const existing = cache.get(where?.id)
        cache.delete(where?.id)
        return existing ?? null
      },
      upsert: async ({ where, create, update }: any) => {
        const existing = cache.get(where?.id)
        const record = existing ? { ...existing, ...update } : { createdAt: new Date(), ...create }
        cache.set(record.id, record)
        return { ...record }
      },
    },
    combo: {
      findMany: async ({ include, orderBy }: any = {}) => {
        const list = Array.from(combos.values())
        if (orderBy?.name === 'asc') list.sort((a, b) => a.name.localeCompare(b.name))
        return list.map((c) => getComboWithItems(c, Boolean(include?.items)))
      },
      findUnique: async ({ where, include }: any) => getComboWithItems(combos.get(where?.id), Boolean(include?.items)),
      create: async ({ data, include }: any) => {
        const record = { ...data }
        combos.set(record.id, record)
        return getComboWithItems(record, Boolean(include?.items))
      },
      update: async ({ where, data, include }: any) => {
        const existing = combos.get(where?.id)
        if (!existing) throw new Error('Combo not found')
        const updated = { ...existing, ...data }
        combos.set(updated.id, updated)
        return getComboWithItems(updated, Boolean(include?.items))
      },
      delete: async ({ where }: any) => {
        const existing = combos.get(where?.id)
        combos.delete(where?.id)
        for (const [id, item] of comboItems.entries()) {
          if (item.comboId === where?.id) comboItems.delete(id)
        }
        return existing ?? null
      },
    },
    comboItem: {
      count: async ({ where }: any = {}) =>
        Array.from(comboItems.values()).filter((i) => !where?.comboId || i.comboId === where.comboId).length,
      create: async ({ data }: any) => {
        const record = { id: randomUUID(), order: 0, ...data }
        comboItems.set(record.id, record)
        return { ...record }
      },
      update: async ({ where, data }: any) => {
        const existing = comboItems.get(where?.id)
        if (!existing) throw new Error('ComboItem not found')
        const updated = { ...existing, ...data }
        comboItems.set(updated.id, updated)
        return { ...updated }
      },
      delete: async ({ where }: any) => {
        const existing = comboItems.get(where?.id)
        comboItems.delete(where?.id)
        return existing ?? null
      },
    },
    chat: {
      findMany: async ({ orderBy }: any = {}) => {
        const list = Array.from(chats.values())
        if (orderBy?.updatedAt === 'desc') list.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        return list.map((c) => ({ ...c }))
      },
      findUnique: async ({ where }: any) => (chats.has(where?.id) ? { ...chats.get(where.id) } : null),
      create: async ({ data }: any) => {
        const now = new Date()
        const record = { id: randomUUID(), title: data.title || 'New Chat', createdAt: now, updatedAt: now }
        chats.set(record.id, record)
        return { ...record }
      },
      update: async ({ where, data }: any) => {
        const existing = chats.get(where?.id)
        if (!existing) throw new Error('Chat not found')
        const updated = { ...existing, ...data, updatedAt: new Date() }
        chats.set(updated.id, updated)
        return { ...updated }
      },
      delete: async ({ where }: any) => {
        const existing = chats.get(where?.id)
        chats.delete(where?.id)
        for (const [id, m] of messages.entries()) {
          if (m.chatId === where?.id) messages.delete(id)
        }
        return existing ?? null
      },
    },
    message: {
      findMany: async ({ where, orderBy }: any = {}) => {
        let list = Array.from(messages.values())
        if (where?.chatId) list = list.filter((m) => m.chatId === where.chatId)
        if (orderBy?.createdAt === 'asc') list.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        return list.map((m) => ({ ...m }))
      },
      create: async ({ data }: any) => {
        const record = { id: randomUUID(), files: '[]', createdAt: new Date(), ...data }
        messages.set(record.id, record)
        const chat = chats.get(record.chatId)
        if (chat) chats.set(chat.id, { ...chat, updatedAt: new Date() })
        return { ...record }
      },
    },
    session: {
      findUnique: async ({ where }: any) => (sessions.has(where?.token) ? { ...sessions.get(where.token) } : null),
      create: async ({ data }: any) => {
        const record = { createdAt: new Date(), ...data }
        sessions.set(record.token, record)
        return { ...record }
      },
      deleteMany: async ({ where }: any) => {
        if (where?.token && sessions.delete(where.token)) return { count: 1 }
        return { count: 0 }
      },
    },
    $disconnect: async () => {},
  } as unknown as PrismaClient
}

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const dbPath = path.resolve(__dirname, 'dev.db')

let prisma: PrismaClient
if (existsSync(dbPath)) {
  try {
    prisma = new PrismaClient()
  } catch {
    console.warn('[AI Studio] Database not connected — using in-memory store')
    prisma = createInMemoryPrisma()
  }
} else {
  console.warn('[AI Studio] SQLite database not found — using in-memory store')
  prisma = createInMemoryPrisma()
}

export default prisma
