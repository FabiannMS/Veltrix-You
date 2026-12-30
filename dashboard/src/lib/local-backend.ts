import bcrypt from 'bcryptjs'
import { CapacitorHttp } from '@capacitor/core'
import type {
  Combo,
  CommunitySkill,
  Personality,
  Provider,
  ProviderUpdate,
  Settings,
  Skill,
  TestResult,
  TokenUsage,
  TunnelStatus,
} from './api'

interface LocalConfig {
  id: 'main'
  password: string
  tunnelUrl: string
  tunnelPort: number
  cavemanMode: boolean
  cacheEnabled: boolean
  cacheTTL: number
  avatarUrl: string
  themeMode: string
  themeAccent: string
  workingDir: string
}

interface LocalComboItem {
  id: string
  model: string
  order: number
  comboId: string
}

interface LocalCombo {
  id: string
  name: string
  items: LocalComboItem[]
}

interface LocalChat {
  id: string
  title: string
  createdAt: string
  updatedAt: string
}

interface LocalMessage {
  id: string
  role: string
  content: string
  files: string
  chatId: string
  createdAt: string
}

interface LocalCacheEntry {
  id: string
  response: string
  model: string
  createdAt: number
  expiresAt: number
}

interface LocalStore {
  config: LocalConfig
  sessions: string[]
  providers: Provider[]
  personality: Personality
  skills: Skill[]
  combos: LocalCombo[]
  chats: LocalChat[]
  messages: LocalMessage[]
  cache: Record<string, LocalCacheEntry>
}

export interface StreamEvent {
  type: 'content' | 'tool_call' | 'tool_result' | 'error'
  content?: string
  id?: string
  tool?: string
  args?: Record<string, any>
  ok?: boolean
  result?: string
  error?: string
}

export interface ChatRequestMessage {
  role: 'user' | 'assistant' | 'system' | 'tool_call'
  content: any
  file?: { name: string; type: string; base64: string }
}

const DB_NAME = 'veltrix_local_db'
const STORE_NAME = 'kv'
const STATE_KEY = 'state_v1'
const FALLBACK_KEY = 'veltrix_local_state_v1'
const APP_START = Date.now()

const DEFAULT_PROVIDERS: Provider[] = [
  { id: 'openrouter', name: 'OpenRouter', apiKey: '', baseUrl: 'https://openrouter.ai/api/v1', selectedModel: 'openai/gpt-4o', isActive: false },
  { id: 'openai', name: 'OpenAI', apiKey: '', baseUrl: 'https://api.openai.com/v1', selectedModel: 'gpt-4o', isActive: false },
  { id: 'anthropic', name: 'Anthropic', apiKey: '', baseUrl: 'https://api.anthropic.com/v1', selectedModel: 'claude-3-5-sonnet-20241022', isActive: false },
  { id: 'google', name: 'Google Gemini', apiKey: '', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', selectedModel: 'gemini-2.0-flash', isActive: false },
  { id: 'groq', name: 'Groq', apiKey: '', baseUrl: 'https://api.groq.com/openai/v1', selectedModel: 'llama-3.3-70b-versatile', isActive: true },
]

const DEFAULT_PERSONALITY: Personality = {
  systemPrompt: 'You are a helpful AI assistant.',
  temperature: 0.7,
  maxTokens: 4096,
  topP: 1.0,
  frequencyPenalty: 0.0,
  activePreset: 'Default',
}

const DEFAULT_SKILLS: Skill[] = [
  { id: 'web-search', name: 'Web Search', description: 'Enables real-time web search capabilities for up-to-date information', systemPrompt: 'You can search the web for current information when needed. Use web search to find recent data, news, and facts.', icon: 'Globe', enabled: false },
  { id: 'code-review', name: 'Code Review', description: 'Systematic code review with security analysis and best practices', systemPrompt: 'When reviewing code, check for security vulnerabilities, performance issues, and adherence to best practices. Provide actionable feedback.', icon: 'Code2', enabled: false },
  { id: 'debugging', name: 'Debugging', description: 'Structured debugging approach with root cause analysis', systemPrompt: 'Follow a systematic approach to debugging: reproduce the issue, isolate variables, check assumptions, and verify fixes.', icon: 'Bug', enabled: false },
  { id: 'creative', name: 'Creative Writing', description: 'Enhanced creative writing with vivid language and narrative structure', systemPrompt: 'Use vivid language, strong narrative structure, and creative techniques. Adapt tone and style to the requested format.', icon: 'Pen', enabled: false },
  { id: 'data-analysis', name: 'Data Analysis', description: 'Structured data analysis with statistical rigor', systemPrompt: 'Approach data analysis methodically: understand the data, clean and preprocess, apply appropriate statistical methods, and visualize results clearly.', icon: 'BarChart3', enabled: false },
]

const COMMUNITY_SKILLS: CommunitySkill[] = [
  { id: 'find-skills', name: 'Find Skills', repo: 'vercel-labs/skills', description: 'Discover and install agent skills from the skills.sh directory', installs: '2.1M' },
  { id: 'frontend-design', name: 'Frontend Design', repo: 'anthropics/skills', description: 'Design and implement beautiful frontend interfaces', installs: '571K' },
  { id: 'react-best-practices', name: 'React Best Practices', repo: 'vercel-labs/agent-skills', description: 'React performance optimization guidelines from Vercel Engineering', installs: '491K' },
  { id: 'agent-browser', name: 'Agent Browser', repo: 'vercel-labs/agent-browser', description: 'Browser automation and web interaction for AI agents', installs: '469K' },
  { id: 'web-design-guidelines', name: 'Web Design Guidelines', repo: 'vercel-labs/agent-skills', description: 'Review UI code for web interface guidelines compliance', installs: '405K' },
  { id: 'caveman', name: 'Caveman', repo: 'juliusbrussee/caveman', description: 'Make your AI agent speak like a caveman', installs: '269K' },
  { id: 'brainstorming', name: 'Brainstorming', repo: 'obra/superpowers', description: 'Explore user intent, requirements and design before implementation', installs: '234K' },
  { id: 'systematic-debugging', name: 'Systematic Debugging', repo: 'obra/superpowers', description: 'Systematic approach to debugging and bug fixing', installs: '153K' },
  { id: 'writing-plans', name: 'Writing Plans', repo: 'obra/superpowers', description: 'Create implementation plans for complex multi-step tasks', installs: '152K' },
  { id: 'test-driven-development', name: 'Test-Driven Development', repo: 'obra/superpowers', description: 'Write tests before implementation code for any feature', installs: '135K' },
  { id: 'seo-audit', name: 'SEO Audit', repo: 'coreyhaines31/marketingskills', description: 'Audit websites for SEO best practices and improvements', installs: '142K' },
  { id: 'supabase', name: 'Supabase', repo: 'supabase/agent-skills', description: 'Supabase integration and best practices for agents', installs: '132K' },
  { id: 'tdd', name: 'TDD', repo: 'mattpocock/skills', description: 'Test-driven development workflow for TypeScript', installs: '277K' },
  { id: 'teach', name: 'Teach', repo: 'mattpocock/skills', description: 'Teach concepts effectively with examples and explanations', installs: '90K' },
]

const TOOL_DEFINITIONS = [
  {
    type: 'function',
    function: {
      name: 'web_search',
      description: 'Search the web for current information. Use this when you need recent news, facts, or any information that might be beyond your knowledge cutoff.',
      parameters: {
        type: 'object',
        properties: { query: { type: 'string', description: 'The search query' } },
        required: ['query'],
      },
    },
  },
]

let memoryStore: LocalStore | null = null
let initPromise: Promise<LocalStore> | null = null
let totalTokensIn = 0
let totalTokensOut = 0
const minBuckets: { time: number; in: number; out: number }[] = []

function recordTokens(inTokens: number, outTokens: number) {
  totalTokensIn += inTokens
  totalTokensOut += outTokens
  const now = Date.now()
  const cutoff = now - 3600000
  for (let i = minBuckets.length - 1; i >= 0; i--) {
    if (minBuckets[i].time < cutoff) minBuckets.splice(i, 1)
  }
  const bucket = minBuckets.find((b) => now - b.time < 60000)
  if (bucket) {
    bucket.in += inTokens
    bucket.out += outTokens
  } else {
    minBuckets.push({ time: now, in: inTokens, out: outTokens })
  }
}

function randomHex(byteLength = 32): string {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(byteLength)
    globalThis.crypto.getRandomValues(bytes)
    return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
  }
  return Array.from({ length: byteLength * 2 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
}

function createId(): string {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return globalThis.crypto.randomUUID()
  }
  return `${Date.now().toString(36)}-${randomHex(8)}`
}

async function hashMessages(messages: any[]): Promise<string> {
  const str = JSON.stringify(messages)
  if (typeof globalThis.crypto?.subtle?.digest === 'function') {
    const buf = new TextEncoder().encode(str)
    const hash = await globalThis.crypto.subtle.digest('SHA-256', buf)
    return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i)
    h1 = Math.imul(h1 ^ ch, 2654435761)
    h2 = Math.imul(h2 ^ ch, 1597334677)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`
}

function createDefaultStore(): LocalStore {
  return {
    config: {
      id: 'main',
      password: bcrypt.hashSync('admin123', 10),
      tunnelUrl: '',
      tunnelPort: 3000,
      cavemanMode: false,
      cacheEnabled: false,
      cacheTTL: 300,
      avatarUrl: '',
      themeMode: 'dark',
      themeAccent: 'indigo',
      workingDir: '',
    },
    sessions: [],
    providers: DEFAULT_PROVIDERS.map((p) => ({ ...p })),
    personality: { ...DEFAULT_PERSONALITY },
    skills: DEFAULT_SKILLS.map((s) => ({ ...s })),
    combos: [],
    chats: [],
    messages: [],
    cache: {},
  }
}

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') return resolve(null)
    try {
      const req = indexedDB.open(DB_NAME, 1)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME)
        }
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

async function readFromIDB(): Promise<LocalStore | null> {
  const db = await openIDB()
  if (!db) return null
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly')
      const req = tx.objectStore(STORE_NAME).get(STATE_KEY)
      req.onsuccess = () => {
        db.close()
        resolve((req.result as LocalStore) || null)
      }
      req.onerror = () => {
        db.close()
        resolve(null)
      }
    } catch {
      db.close()
      resolve(null)
    }
  })
}

async function writeToIDB(store: LocalStore): Promise<boolean> {
  const db = await openIDB()
  if (!db) return false
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite')
      tx.objectStore(STORE_NAME).put(store, STATE_KEY)
      tx.oncomplete = () => {
        db.close()
        resolve(true)
      }
      tx.onerror = () => {
        db.close()
        resolve(false)
      }
    } catch {
      db.close()
      resolve(false)
    }
  })
}

async function loadStore(): Promise<LocalStore> {
  if (memoryStore) return memoryStore
  if (initPromise) return initPromise
  initPromise = (async () => {
    let loaded = await readFromIDB()
    if (!loaded) {
      try {
        const raw = localStorage.getItem(FALLBACK_KEY)
        if (raw) loaded = JSON.parse(raw) as LocalStore
      } catch {}
    }
    if (!loaded || !loaded.config) {
      loaded = createDefaultStore()
      await persistStore(loaded)
    } else {
      // Ensure newly expected defaults exist on older snapshots
      loaded.sessions = loaded.sessions || []
      loaded.providers = loaded.providers?.length ? loaded.providers : DEFAULT_PROVIDERS.map((p) => ({ ...p }))
      loaded.personality = { ...DEFAULT_PERSONALITY, ...(loaded.personality || {}) }
      loaded.skills = loaded.skills?.length ? loaded.skills : DEFAULT_SKILLS.map((s) => ({ ...s }))
      loaded.combos = loaded.combos || []
      loaded.chats = loaded.chats || []
      loaded.messages = loaded.messages || []
      loaded.cache = loaded.cache || {}
    }
    memoryStore = loaded
    return loaded
  })()
  return initPromise
}

async function persistStore(store: LocalStore): Promise<void> {
  memoryStore = store
  const savedIDB = await writeToIDB(store)
  if (!savedIDB) {
    try {
      localStorage.setItem(FALLBACK_KEY, JSON.stringify(store))
    } catch {}
  }
}

function getSettingsProjection(config: LocalConfig): Settings {
  return {
    cavemanMode: config.cavemanMode,
    cacheEnabled: config.cacheEnabled,
    cacheTTL: config.cacheTTL,
    avatarUrl: config.avatarUrl,
    themeMode: config.themeMode,
    themeAccent: config.themeAccent,
    workingDir: config.workingDir,
  }
}

function sortCombo(combo: LocalCombo): Combo {
  return {
    ...combo,
    items: [...combo.items].sort((a, b) => a.order - b.order),
  }
}

function parseSkillMarkdown(text: string, fallbackName: string): { name: string; description: string; systemPrompt: string } {
  const lines = text.split('\n')
  const titleMatch = text.match(/^#\s+(.+)/m)
  let name = fallbackName
  let systemPrompt = text
  let description = ''
  if (titleMatch) {
    name = titleMatch[1].trim()
    const titleIndex = lines.findIndex((l) => l.startsWith('# '))
    const contentLines = lines.slice(titleIndex + 1).filter((l) => l.trim())
    systemPrompt = contentLines.join('\n')
    if (contentLines[0] && !contentLines[0].startsWith('#')) {
      description = contentLines[0].slice(0, 120)
    }
  }
  return { name, description, systemPrompt }
}

interface HttpResult {
  ok: boolean
  status: number
  data: any
  text: string
}

async function crossOriginRequest(
  url: string,
  options: { method?: string; headers?: Record<string, string>; body?: any } = {}
): Promise<HttpResult> {
  const method = options.method || 'GET'
  const headers = options.headers || {}
  try {
    const res = await fetch(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
    const text = await res.text()
    let data: any = text
    try {
      data = JSON.parse(text)
    } catch {}
    return { ok: res.ok, status: res.status, data, text }
  } catch {
    const nativeRes = await CapacitorHttp.request({
      url,
      method,
      headers,
      data: options.body,
      responseType: 'text',
    })
    const raw = nativeRes.data
    const text = typeof raw === 'string' ? raw : JSON.stringify(raw ?? '')
    let data: any = raw
    if (typeof raw === 'string') {
      try {
        data = JSON.parse(raw)
      } catch {}
    }
    return {
      ok: nativeRes.status >= 200 && nativeRes.status < 300,
      status: nativeRes.status,
      data,
      text,
    }
  }
}

async function executeWebSearch(query: string): Promise<string> {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`
  const res = await crossOriginRequest(url, { headers: { 'User-Agent': 'Veltrix/1.0' } })
  if (!res.ok) throw new Error(`Search failed: ${res.status}`)

  const data = typeof res.data === 'object' && res.data ? res.data : JSON.parse(res.text)
  const parts: string[] = []

  if (data.AbstractText) {
    parts.push(`**${data.Heading || query}**`)
    parts.push(data.AbstractText)
    if (data.AbstractURL) parts.push(`Source: ${data.AbstractURL}`)
  }

  if (data.RelatedTopics?.length) {
    const results = data.RelatedTopics.slice(0, 8).flatMap((t: any) =>
      t.Topics ? t.Topics.slice(0, 3) : [t]
    )
    if (results.length) {
      if (parts.length) parts.push('')
      parts.push('**Search Results:**')
      for (const r of results.slice(0, 8)) {
        parts.push(`- ${r.Text}${r.FirstURL ? ` (${r.FirstURL})` : ''}`)
      }
    }
  }

  return parts.length > 0 ? parts.join('\n') : 'No results found. Try a different query.'
}

function attachFiles(messages: ChatRequestMessage[]): any[] {
  return messages.map((msg) => {
    if (msg.file) {
      const { name, type, base64 } = msg.file
      const dataUrl = `data:${type};base64,${base64}`
      if (type.startsWith('image/')) {
        return {
          role: msg.role,
          content: [
            { type: 'text', text: msg.content || `[File: ${name}]` },
            { type: 'image_url', image_url: { url: dataUrl } },
          ],
        }
      }
      return {
        role: msg.role,
        content: msg.content || `[Attached file: ${name}]\n\n${base64.slice(0, 1000)}...`,
      }
    }
    return { role: msg.role, content: msg.content }
  })
}

async function* parseSseStream(res: Response): AsyncGenerator<StreamEvent> {
  const reader = res.body?.getReader()
  if (!reader) {
    yield { type: 'error', error: 'No response body' }
    return
  }
  const decoder = new TextDecoder()
  let buffer = ''
  let accumulated = ''
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data: ')) continue
      const data = line.slice(6).trim()
      if (data === '[DONE]') return
      try {
        const json = JSON.parse(data)
        const raw =
          json.choices?.[0]?.delta?.content
          || json.delta?.text
          || json.candidates?.[0]?.content?.parts?.[0]?.text
          || ''
        if (!raw) continue
        const delta = raw.startsWith(accumulated) ? raw.slice(accumulated.length) : raw
        accumulated += delta
        if (delta) yield { type: 'content', content: delta }
      } catch {}
    }
  }
}

function extractTextFromSseString(raw: string): string {
  let out = ''
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data: ')) continue
    const data = line.slice(6).trim()
    if (!data || data === '[DONE]') continue
    try {
      const json = JSON.parse(data)
      const chunk =
        json.choices?.[0]?.delta?.content
        || json.choices?.[0]?.message?.content
        || json.delta?.text
        || json.candidates?.[0]?.content?.parts?.[0]?.text
        || ''
      if (chunk) {
        const delta = chunk.startsWith(out) ? chunk.slice(out.length) : chunk
        out += delta
      }
    } catch {}
  }
  return out
}

function safeJSONParse(s: string): Record<string, any> {
  try {
    return JSON.parse(s)
  } catch {
    return {}
  }
}

async function* streamAnthropic(
  messages: any[],
  model: string,
  apiKey: string,
  systemPrompt: string | undefined,
  personality: Personality
): AsyncGenerator<StreamEvent> {
  const body: Record<string, unknown> = {
    model,
    max_tokens: personality.maxTokens,
    temperature: personality.temperature,
    top_p: personality.topP,
    stream: true,
    messages,
  }
  if (systemPrompt) body.system = systemPrompt
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-api-key': apiKey,
    'anthropic-version': '2023-06-01',
    'anthropic-dangerous-direct-browser-access': 'true',
  }
  try {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      yield { type: 'error', error: `Anthropic Error: ${await res.text()}` }
      return
    }
    yield* parseSseStream(res)
  } catch {
    const nativeRes = await crossOriginRequest('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers,
      body: { ...body, stream: false },
    })
    if (!nativeRes.ok) {
      yield { type: 'error', error: `Anthropic Error: ${nativeRes.text}` }
      return
    }
    const text = nativeRes.data?.content?.map((c: any) => c.text || '').join('') || ''
    if (text) yield { type: 'content', content: text }
  }
}

async function* streamGemini(
  messages: any[],
  model: string,
  apiKey: string,
  baseUrl: string,
  systemPrompt: string | undefined,
  personality: Personality
): AsyncGenerator<StreamEvent> {
  const contents = messages.map((m: any) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: typeof m.content === 'string'
      ? [{ text: m.content }]
      : Array.isArray(m.content)
        ? m.content.map((part: any) => {
            if (part?.type === 'text') return { text: part.text }
            if (part?.type === 'image_url' && typeof part.image_url?.url === 'string') {
              const match = part.image_url.url.match(/^data:([^;]+);base64,(.+)$/)
              if (match) return { inline_data: { mime_type: match[1], data: match[2] } }
            }
            return { text: JSON.stringify(part) }
          })
        : [{ text: String(m.content ?? '') }],
  }))
  const body: Record<string, unknown> = {
    contents,
    generationConfig: {
      temperature: personality.temperature,
      maxOutputTokens: personality.maxTokens,
      topP: personality.topP,
    },
  }
  if (systemPrompt) body.system_instruction = { parts: [{ text: systemPrompt }] }
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const url = `${cleanBase}/models/${model}:streamGenerateContent?alt=sse&key=${apiKey}`
  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!res.ok) {
      yield { type: 'error', error: `Gemini Error: ${await res.text()}` }
      return
    }
    yield* parseSseStream(res)
  } catch {
    const nativeRes = await crossOriginRequest(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    })
    if (!nativeRes.ok) {
      yield { type: 'error', error: `Gemini Error: ${nativeRes.text}` }
      return
    }
    const text = extractTextFromSseString(nativeRes.text)
    if (text) yield { type: 'content', content: text }
  }
}

async function* streamOpenAICompat(
  provider: Provider,
  chatMsgs: any[],
  systemPrompt: string | undefined,
  personality: Personality
): AsyncGenerator<StreamEvent> {
  const cleanBase = provider.baseUrl.replace(/\/+$/, '')
  const url = `${cleanBase}/chat/completions`
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${provider.apiKey}`,
  }
  if (provider.id === 'openrouter') {
    headers['HTTP-Referer'] = 'https://veltrix.app'
    headers['X-Title'] = 'Veltrix'
  }

  const msgs: any[] = systemPrompt
    ? [{ role: 'system', content: systemPrompt }, ...chatMsgs]
    : [...chatMsgs]

  let useTools = true
  while (true) {
    if (useTools) {
      const toolBody: Record<string, unknown> = {
        model: provider.selectedModel,
        messages: msgs,
        tools: TOOL_DEFINITIONS,
        stream: false,
        temperature: personality.temperature,
        max_tokens: personality.maxTokens,
        top_p: personality.topP,
        frequency_penalty: personality.frequencyPenalty,
      }
      let checkRes: HttpResult
      try {
        checkRes = await crossOriginRequest(url, { method: 'POST', headers, body: toolBody })
      } catch (err: any) {
        yield { type: 'error', error: `Network Error: ${err?.message || 'Failed to connect to provider'}` }
        return
      }
      if (!checkRes.ok) {
        // Retry without tools if the selected model doesn't support tool calling
        if (checkRes.status === 400 || checkRes.status === 422) {
          useTools = false
          continue
        }
        yield { type: 'error', error: `API Error: ${checkRes.text}` }
        return
      }
      const choice = checkRes.data?.choices?.[0]
      const msg = choice?.message
      if (msg?.tool_calls && msg.tool_calls.length > 0) {
        for (const tc of msg.tool_calls) {
          const args = safeJSONParse(tc.function?.arguments || '{}')
          yield { type: 'tool_call', id: tc.id, tool: tc.function?.name, args }
          let toolResult: string
          let toolOk = true
          try {
            if (tc.function?.name === 'web_search') {
              toolResult = await executeWebSearch(String(args.query || ''))
            } else {
              toolResult = `Error: Tool "${tc.function?.name}" requires the desktop/server backend.`
              toolOk = false
            }
          } catch (err: any) {
            toolResult = `Error: ${err?.message || 'Tool failed'}`
            toolOk = false
          }
          yield {
            type: 'tool_result',
            id: tc.id,
            ok: toolOk,
            result: toolOk ? toolResult : undefined,
            error: toolOk ? undefined : toolResult,
          }
          msgs.push({ role: 'assistant', content: null, tool_calls: [tc] })
          msgs.push({ role: 'tool', tool_call_id: tc.id, content: toolResult })
        }
        continue
      }
      if (typeof msg?.content === 'string' && msg.content.length > 0) {
        yield { type: 'content', content: msg.content }
        return
      }
      useTools = false
    }

    const streamBody: Record<string, unknown> = {
      model: provider.selectedModel,
      messages: msgs,
      stream: true,
      temperature: personality.temperature,
      max_tokens: personality.maxTokens,
      top_p: personality.topP,
      frequency_penalty: personality.frequencyPenalty,
    }
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(streamBody),
      })
      if (!res.ok) {
        yield { type: 'error', error: `API Error: ${await res.text()}` }
        return
      }
      yield* parseSseStream(res)
      return
    } catch {
      const fallbackRes = await crossOriginRequest(url, {
        method: 'POST',
        headers,
        body: { ...streamBody, stream: false },
      })
      if (!fallbackRes.ok) {
        yield { type: 'error', error: `API Error: ${fallbackRes.text}` }
        return
      }
      const content = fallbackRes.data?.choices?.[0]?.message?.content || ''
      if (content) yield { type: 'content', content }
      return
    }
  }
}

export const localBackend = {
  async login(password: string): Promise<{ token: string }> {
    const store = await loadStore()
    if (!password || !bcrypt.compareSync(password, store.config.password)) {
      throw Object.assign(new Error('Invalid password'), { status: 401 })
    }
    const token = randomHex(32)
    store.sessions.push(token)
    await persistStore(store)
    return { token }
  },

  async logout(): Promise<void> {
    const store = await loadStore()
    const token = localStorage.getItem('token')
    if (token) {
      store.sessions = store.sessions.filter((t) => t !== token)
      await persistStore(store)
    }
  },

  async changePassword(oldPassword: string, newPassword: string): Promise<{ ok: boolean }> {
    if (!oldPassword || !newPassword) throw new Error('oldPassword and newPassword required')
    if (newPassword.length < 4) throw new Error('New password must be at least 4 characters')
    const store = await loadStore()
    if (!bcrypt.compareSync(oldPassword, store.config.password)) {
      throw Object.assign(new Error('Current password is incorrect'), { status: 401 })
    }
    store.config.password = bcrypt.hashSync(newPassword, 10)
    await persistStore(store)
    return { ok: true }
  },

  async getProviders(): Promise<Provider[]> {
    const store = await loadStore()
    return store.providers.map((p) => ({ ...p }))
  },

  async createProvider(data: {
    id: string
    name: string
    baseUrl: string
    apiKey?: string
    selectedModel?: string
    isActive?: boolean
  }): Promise<Provider> {
    const store = await loadStore()
    if (store.providers.some((p) => p.id === data.id)) {
      throw new Error('Provider with this ID already exists')
    }
    if (data.isActive) {
      store.providers.forEach((p) => { p.isActive = false })
    }
    const provider: Provider = {
      id: data.id,
      name: data.name,
      baseUrl: data.baseUrl,
      apiKey: data.apiKey || '',
      selectedModel: data.selectedModel || '',
      isActive: data.isActive ?? false,
    }
    store.providers.push(provider)
    await persistStore(store)
    return { ...provider }
  },

  async updateProvider(id: string, data: ProviderUpdate): Promise<Provider> {
    const store = await loadStore()
    const provider = store.providers.find((p) => p.id === id)
    if (!provider) throw new Error('Provider not found')
    if (data.apiKey !== undefined) provider.apiKey = data.apiKey
    if (data.selectedModel !== undefined) provider.selectedModel = data.selectedModel
    if (data.baseUrl !== undefined) provider.baseUrl = data.baseUrl
    if (data.name !== undefined) provider.name = data.name
    if (data.isActive !== undefined) {
      if (data.isActive) {
        store.providers.forEach((p) => { p.isActive = false })
      }
      provider.isActive = data.isActive
    }
    await persistStore(store)
    return { ...provider }
  },

  async fetchProviderModels(id: string): Promise<string[]> {
    const store = await loadStore()
    const provider = store.providers.find((p) => p.id === id)
    if (!provider) throw new Error('Provider not found')
    try {
      const cleanBase = provider.baseUrl.replace(/\/+$/, '')
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (provider.apiKey) headers.Authorization = `Bearer ${provider.apiKey}`
      const res = await crossOriginRequest(`${cleanBase}/models`, { headers })
      if (!res.ok) {
        if (id === 'openrouter') {
          const r2 = await crossOriginRequest('https://openrouter.ai/api/v1/models')
          if (r2.ok && r2.data) {
            return r2.data.data?.map((m: any) => m.id) || r2.data.data?.map((m: any) => m.slug) || []
          }
        }
        return []
      }
      const data = res.data || {}
      return data.data?.map((m: any) => m.id) || data.models?.map((m: any) => m.id) || Object.keys(data)
    } catch {
      return []
    }
  },

  async testProvider(id: string): Promise<TestResult> {
    const store = await loadStore()
    const provider = store.providers.find((p) => p.id === id)
    if (!provider) throw new Error('Provider not found')
    try {
      const cleanBase = provider.baseUrl.replace(/\/+$/, '')
      if (id === 'anthropic') {
        const res = await crossOriginRequest('https://api.anthropic.com/v1/messages', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': provider.apiKey,
            'anthropic-version': '2023-06-01',
            'anthropic-dangerous-direct-browser-access': 'true',
          },
          body: { model: provider.selectedModel, max_tokens: 10, messages: [{ role: 'user', content: 'ping' }] },
        })
        if (!res.ok) throw new Error(res.text)
      } else if (id === 'google') {
        const res = await crossOriginRequest(
          `${cleanBase}/models/${provider.selectedModel}:generateContent?key=${provider.apiKey}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: { contents: [{ parts: [{ text: 'ping' }] }] },
          }
        )
        if (!res.ok) throw new Error(res.text)
      } else {
        const res = await crossOriginRequest(`${cleanBase}/chat/completions`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${provider.apiKey}`,
          },
          body: { model: provider.selectedModel, messages: [{ role: 'user', content: 'ping' }], max_tokens: 10 },
        })
        if (!res.ok) throw new Error(res.text)
      }
      return { ok: true, message: 'Connection successful' }
    } catch (e: any) {
      return { ok: false, message: e?.message || 'Connection failed' }
    }
  },

  async getPersonality(): Promise<Personality> {
    const store = await loadStore()
    return { ...store.personality }
  },

  async updatePersonality(data: Partial<Personality>): Promise<Personality> {
    const store = await loadStore()
    store.personality = { ...store.personality, ...data }
    await persistStore(store)
    return { ...store.personality }
  },

  async getSettings(): Promise<Settings> {
    const store = await loadStore()
    return getSettingsProjection(store.config)
  },

  async updateSettings(data: Partial<Settings>): Promise<Settings> {
    const store = await loadStore()
    if (data.cavemanMode !== undefined) store.config.cavemanMode = data.cavemanMode
    if (data.cacheEnabled !== undefined) store.config.cacheEnabled = data.cacheEnabled
    if (data.cacheTTL !== undefined) store.config.cacheTTL = data.cacheTTL
    if (data.avatarUrl !== undefined) store.config.avatarUrl = data.avatarUrl
    if (data.themeMode !== undefined) store.config.themeMode = data.themeMode
    if (data.themeAccent !== undefined) store.config.themeAccent = data.themeAccent
    if (data.workingDir !== undefined) store.config.workingDir = data.workingDir
    await persistStore(store)
    return getSettingsProjection(store.config)
  },

  async getTunnelStatus(): Promise<TunnelStatus> {
    const store = await loadStore()
    return { running: false, url: store.config.tunnelUrl }
  },

  async startTunnel(): Promise<TunnelStatus> {
    throw new Error('Cloudflare Tunnel requires a desktop or server host running cloudflared.')
  },

  async stopTunnel(): Promise<TunnelStatus> {
    return { running: false, url: '' }
  },

  async getTokenUsage(): Promise<TokenUsage> {
    const hourly = minBuckets.reduce((a, b) => ({ in: a.in + b.in, out: a.out + b.out }), { in: 0, out: 0 })
    return { totalTokensIn, totalTokensOut, hourly }
  },

  async getTokenHistory(): Promise<{ time: number; in: number; out: number }[]> {
    return minBuckets.slice(-30)
  },

  async getUptime(): Promise<{ start: number; uptime: number }> {
    return { start: APP_START, uptime: Date.now() - APP_START }
  },

  async getSkills(): Promise<Skill[]> {
    const store = await loadStore()
    return [...store.skills].sort((a, b) => a.name.localeCompare(b.name))
  },

  async updateSkill(id: string, data: Partial<Skill>): Promise<Skill> {
    const store = await loadStore()
    const skill = store.skills.find((s) => s.id === id)
    if (!skill) throw new Error('Skill not found')
    Object.assign(skill, data)
    await persistStore(store)
    return { ...skill }
  },

  async toggleSkill(id: string): Promise<Skill> {
    const store = await loadStore()
    const skill = store.skills.find((s) => s.id === id)
    if (!skill) throw new Error('Skill not found')
    skill.enabled = !skill.enabled
    await persistStore(store)
    return { ...skill }
  },

  async createSkill(data: { name: string; description?: string; systemPrompt?: string; icon?: string }): Promise<Skill> {
    const store = await loadStore()
    const id = data.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || createId()
    const skill: Skill = {
      id,
      name: data.name,
      description: data.description || '',
      systemPrompt: data.systemPrompt || '',
      icon: data.icon || 'Lightbulb',
      enabled: false,
    }
    const existingIdx = store.skills.findIndex((s) => s.id === id)
    if (existingIdx >= 0) store.skills[existingIdx] = skill
    else store.skills.push(skill)
    await persistStore(store)
    return { ...skill }
  },

  async getCommunitySkills(): Promise<CommunitySkill[]> {
    return [...COMMUNITY_SKILLS]
  },

  async installCommunitySkill(repo: string): Promise<Skill> {
    const res = await crossOriginRequest(`https://raw.githubusercontent.com/${repo}/main/SKILL.md`)
    if (!res.ok) throw new Error(`Failed to fetch SKILL.md from ${repo}`)
    const text = typeof res.data === 'string' ? res.data : res.text
    const parsed = parseSkillMarkdown(text, repo.split('/').pop() || 'Untitled')
    const id = repo.replace('/', '-').toLowerCase()
    const store = await loadStore()
    const existing = store.skills.find((s) => s.id === id)
    if (existing) {
      existing.name = parsed.name
      existing.description = parsed.description
      existing.systemPrompt = parsed.systemPrompt
      await persistStore(store)
      return { ...existing }
    }
    const skill: Skill = {
      id,
      name: parsed.name,
      description: parsed.description,
      systemPrompt: parsed.systemPrompt,
      icon: 'Lightbulb',
      enabled: false,
    }
    store.skills.push(skill)
    await persistStore(store)
    return { ...skill }
  },

  async getCombos(): Promise<Combo[]> {
    const store = await loadStore()
    return [...store.combos].sort((a, b) => a.name.localeCompare(b.name)).map(sortCombo)
  },

  async createCombo(name: string): Promise<Combo> {
    const store = await loadStore()
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now()
    const combo: LocalCombo = { id, name, items: [] }
    store.combos.push(combo)
    await persistStore(store)
    return sortCombo(combo)
  },

  async updateCombo(id: string, name: string): Promise<Combo> {
    const store = await loadStore()
    const combo = store.combos.find((c) => c.id === id)
    if (!combo) throw new Error('Combo not found')
    combo.name = name
    await persistStore(store)
    return sortCombo(combo)
  },

  async deleteCombo(id: string): Promise<void> {
    const store = await loadStore()
    store.combos = store.combos.filter((c) => c.id !== id)
    await persistStore(store)
  },

  async addComboItem(comboId: string, model: string): Promise<Combo> {
    const store = await loadStore()
    const combo = store.combos.find((c) => c.id === comboId)
    if (!combo) throw new Error('Combo not found')
    combo.items.push({ id: createId(), model, comboId, order: combo.items.length })
    await persistStore(store)
    return sortCombo(combo)
  },

  async updateComboItem(comboId: string, itemId: string, model: string): Promise<Combo> {
    const store = await loadStore()
    const combo = store.combos.find((c) => c.id === comboId)
    if (!combo) throw new Error('Combo not found')
    const item = combo.items.find((i) => i.id === itemId)
    if (item) item.model = model
    await persistStore(store)
    return sortCombo(combo)
  },

  async deleteComboItem(comboId: string, itemId: string): Promise<Combo> {
    const store = await loadStore()
    const combo = store.combos.find((c) => c.id === comboId)
    if (!combo) throw new Error('Combo not found')
    combo.items = combo.items.filter((i) => i.id !== itemId)
    await persistStore(store)
    return sortCombo(combo)
  },

  async reorderComboItems(comboId: string, itemIds: string[]): Promise<Combo> {
    const store = await loadStore()
    const combo = store.combos.find((c) => c.id === comboId)
    if (!combo) throw new Error('Combo not found')
    itemIds.forEach((itemId, idx) => {
      const item = combo.items.find((i) => i.id === itemId)
      if (item) item.order = idx
    })
    await persistStore(store)
    return sortCombo(combo)
  },

  async getChats(): Promise<{ id: string; title: string; updatedAt: string }[]> {
    const store = await loadStore()
    return [...store.chats]
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime())
      .map((c) => ({ id: c.id, title: c.title, updatedAt: c.updatedAt }))
  },

  async createChat(title?: string): Promise<{ id: string; title: string; updatedAt: string }> {
    const store = await loadStore()
    const now = new Date().toISOString()
    const chat: LocalChat = { id: createId(), title: title || 'New Chat', createdAt: now, updatedAt: now }
    store.chats.push(chat)
    await persistStore(store)
    return { id: chat.id, title: chat.title, updatedAt: chat.updatedAt }
  },

  async renameChat(id: string, title: string): Promise<LocalChat> {
    const store = await loadStore()
    const chat = store.chats.find((c) => c.id === id)
    if (!chat) throw new Error('Chat not found')
    chat.title = title
    chat.updatedAt = new Date().toISOString()
    await persistStore(store)
    return { ...chat }
  },

  async deleteChat(id: string): Promise<void> {
    const store = await loadStore()
    store.chats = store.chats.filter((c) => c.id !== id)
    store.messages = store.messages.filter((m) => m.chatId !== id)
    await persistStore(store)
  },

  async getChatMessages(id: string): Promise<LocalMessage[]> {
    const store = await loadStore()
    return store.messages
      .filter((m) => m.chatId === id)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
      .map((m) => ({ ...m }))
  },

  async *streamChat(chatId: string | null, rawMessages: ChatRequestMessage[]): AsyncGenerator<StreamEvent> {
    const store = await loadStore()
    let messages = rawMessages.filter((m) => m.role !== 'tool_call')

    if (store.config.cavemanMode) {
      messages = [
        {
          role: 'system',
          content: 'You are a caveman. Speak only in short, simple caveman language. Use grunts, single words, and very basic sentences. Keep responses under 50 words. Example: "Me help you. You ask question. Me answer good."',
        },
        ...messages,
      ]
    }

    const cacheKey = await hashMessages(messages)
    if (store.config.cacheEnabled) {
      const cached = store.cache[cacheKey]
      if (cached) {
        if (Date.now() <= cached.expiresAt) {
          const inputTokens = Math.ceil(JSON.stringify(messages).length / 4)
          const outputTokens = Math.ceil(cached.response.length / 4)
          recordTokens(inputTokens, outputTokens)
          yield { type: 'content', content: cached.response }
          return
        }
        delete store.cache[cacheKey]
      }
    }

    const lastUserMsg = [...messages].reverse().find((m) => m.role === 'user')
    const userContent = typeof lastUserMsg?.content === 'string' ? lastUserMsg.content : ''
    if (chatId) {
      const chat = store.chats.find((c) => c.id === chatId)
      const now = new Date().toISOString()
      if (chat) {
        if (chat.title === 'New Chat' && userContent) {
          chat.title = userContent.slice(0, 80)
        }
        chat.updatedAt = now
      }
      const fileMeta = lastUserMsg?.file ? [{ name: lastUserMsg.file.name, type: lastUserMsg.file.type }] : []
      store.messages.push({
        id: createId(),
        role: 'user',
        content: userContent,
        files: JSON.stringify(fileMeta),
        chatId,
        createdAt: now,
      })
      await persistStore(store)
    }

    const provider = store.providers.find((p) => p.isActive)
    if (!provider) {
      yield { type: 'error', error: 'No active provider' }
      return
    }
    if (!provider.apiKey) {
      yield { type: 'error', error: `API key not set for ${provider.name}` }
      return
    }

    const skillsPrompt = store.skills
      .filter((s) => s.enabled)
      .map((s) => s.systemPrompt)
      .filter(Boolean)
      .join('\n\n')

    let systemPrompt =
      store.personality.systemPrompt && store.personality.systemPrompt !== 'You are a helpful AI assistant.'
        ? store.personality.systemPrompt
        : undefined
    if (systemPrompt && skillsPrompt) systemPrompt += '\n\n' + skillsPrompt
    else if (skillsPrompt) systemPrompt = skillsPrompt

    const cavemanSys = messages.find((m) => m.role === 'system')?.content
    if (cavemanSys) {
      systemPrompt = systemPrompt ? `${cavemanSys}\n\n${systemPrompt}` : cavemanSys
    }

    const attached = attachFiles(messages.filter((m) => m.role !== 'system'))

    let fullResponse = ''
    try {
      const gen =
        provider.id === 'anthropic'
          ? streamAnthropic(attached, provider.selectedModel, provider.apiKey, systemPrompt, store.personality)
          : provider.id === 'google'
            ? streamGemini(attached, provider.selectedModel, provider.apiKey, provider.baseUrl, systemPrompt, store.personality)
            : streamOpenAICompat(provider, attached, systemPrompt, store.personality)

      for await (const event of gen) {
        if (event.type === 'content' && event.content) {
          fullResponse += event.content
        }
        yield event
      }

      const inputChars = messages.reduce(
        (s, m) => s + (typeof m.content === 'string' ? m.content.length : JSON.stringify(m.content).length),
        0
      )
      recordTokens(Math.ceil(inputChars / 4), Math.ceil(fullResponse.length / 4))

      if (store.config.cacheEnabled && fullResponse) {
        store.cache[cacheKey] = {
          id: cacheKey,
          response: fullResponse,
          model: provider.selectedModel || 'unknown',
          createdAt: Date.now(),
          expiresAt: Date.now() + (store.config.cacheTTL || 300) * 1000,
        }
      }

      if (chatId && fullResponse) {
        const now = new Date().toISOString()
        const chat = store.chats.find((c) => c.id === chatId)
        if (chat) chat.updatedAt = now
        store.messages.push({
          id: createId(),
          role: 'assistant',
          content: fullResponse,
          files: '[]',
          chatId,
          createdAt: now,
        })
      }

      await persistStore(store)
    } catch (e: any) {
      yield { type: 'error', error: e?.message || 'Chat stream failed' }
    }
  },
}
