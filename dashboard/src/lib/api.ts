import { Capacitor } from '@capacitor/core'
import { localBackend, type ChatRequestMessage, type StreamEvent } from './local-backend'

export const AUTH_CHANGE_EVENT = 'veltrix:auth-change'

export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform()
  } catch {
    return false
  }
}

export function getServerUrl(): string {
  const envUrl = (import.meta.env.VITE_API_URL || '').trim()
  return envUrl ? envUrl.replace(/\/+$/, '') : ''
}

export function isStandaloneMode(): boolean {
  return isNativeApp() && !getServerUrl()
}

export function getDashboardHomePath(): string {
  return isNativeApp() ? '/' : '/dashboard'
}

export function clearAuthToken(): void {
  localStorage.removeItem('token')
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT))
}

export function apiUrl(path: string): string {
  const normalized = path.startsWith('/') ? path : `/${path}`
  const base = getServerUrl()
  return `${base}/api${normalized}`
}

export class ApiError extends Error {
  status: number
  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('token')
  let res: Response
  try {
    res = await fetch(apiUrl(path), {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options?.headers,
      },
    })
  } catch {
    throw new ApiError('Unable to reach server', 0)
  }
  if (!res.ok) {
    const err = await res.text()
    if (res.status === 401 && path !== '/auth/login') {
      clearAuthToken()
    }
    throw new ApiError(err || `HTTP ${res.status}`, res.status)
  }
  const contentType = res.headers.get('content-type') || ''
  if (!contentType.includes('application/json')) {
    throw new ApiError('Unexpected non-JSON server response', res.status)
  }
  return res.json()
}

export interface Provider {
  id: string
  name: string
  apiKey: string
  selectedModel: string
  baseUrl: string
  isActive: boolean
}

export interface Personality {
  systemPrompt: string
  temperature: number
  maxTokens: number
  topP: number
  frequencyPenalty: number
  activePreset: string
}

export interface TunnelStatus {
  running: boolean
  url: string
}

export interface TokenUsage {
  totalTokensIn: number
  totalTokensOut: number
  hourly: { in: number; out: number }
}

export interface TestResult {
  ok: boolean
  message: string
}

export interface ComboItem {
  id: string
  model: string
  order: number
  comboId: string
}

export interface Combo {
  id: string
  name: string
  items: ComboItem[]
}

export interface Settings {
  cavemanMode: boolean
  cacheEnabled: boolean
  cacheTTL: number
  avatarUrl: string
  themeMode: string
  themeAccent: string
  workingDir: string
}

export interface CommunitySkill {
  id: string
  name: string
  repo: string
  description: string
  installs: string
}

export interface Skill {
  id: string
  name: string
  description: string
  systemPrompt: string
  icon: string
  enabled: boolean
}

export type ProviderUpdate = Omit<Partial<Provider>, 'id'>

export const api = {
  login: (password: string) =>
    isStandaloneMode()
      ? localBackend.login(password)
      : request<{ token: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ password }) }),

  logout: () =>
    isStandaloneMode()
      ? localBackend.logout()
      : request<void>('/auth/logout', { method: 'POST' }),

  changePassword: (oldPassword: string, newPassword: string) =>
    isStandaloneMode()
      ? localBackend.changePassword(oldPassword, newPassword)
      : request<{ ok: boolean }>('/auth/password', { method: 'PUT', body: JSON.stringify({ oldPassword, newPassword }) }),

  getProviders: () =>
    isStandaloneMode()
      ? localBackend.getProviders()
      : request<Provider[]>('/config/providers'),

  createProvider: (data: { id: string; name: string; baseUrl: string; apiKey?: string; selectedModel?: string; isActive?: boolean }) =>
    isStandaloneMode()
      ? localBackend.createProvider(data)
      : request<Provider>('/config/providers', { method: 'POST', body: JSON.stringify(data) }),

  updateProvider: (id: string, data: ProviderUpdate) =>
    isStandaloneMode()
      ? localBackend.updateProvider(id, data)
      : request<Provider>(`/config/providers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  fetchProviderModels: (id: string) =>
    isStandaloneMode()
      ? localBackend.fetchProviderModels(id)
      : request<string[]>(`/config/providers/${id}/models`),

  getPersonality: () =>
    isStandaloneMode()
      ? localBackend.getPersonality()
      : request<Personality>('/config/personality'),

  updatePersonality: (data: Partial<Personality>) =>
    isStandaloneMode()
      ? localBackend.updatePersonality(data)
      : request<Personality>('/config/personality', { method: 'PUT', body: JSON.stringify(data) }),

  getTunnelStatus: () =>
    isStandaloneMode()
      ? localBackend.getTunnelStatus()
      : request<TunnelStatus>('/tunnel/status'),

  startTunnel: () =>
    isStandaloneMode()
      ? localBackend.startTunnel()
      : request<TunnelStatus>('/tunnel/start', { method: 'POST' }),

  stopTunnel: () =>
    isStandaloneMode()
      ? localBackend.stopTunnel()
      : request<TunnelStatus>('/tunnel/stop', { method: 'POST' }),

  testProvider: (id: string) =>
    isStandaloneMode()
      ? localBackend.testProvider(id)
      : request<TestResult>(`/config/providers/${id}/test`, { method: 'POST' }),

  getTokenUsage: () =>
    isStandaloneMode()
      ? localBackend.getTokenUsage()
      : request<TokenUsage>('/stats/tokens'),

  getTokenHistory: () =>
    isStandaloneMode()
      ? localBackend.getTokenHistory()
      : request<{ time: number; in: number; out: number }[]>('/stats/token-history'),

  getUptime: () =>
    isStandaloneMode()
      ? localBackend.getUptime()
      : request<{ start: number; uptime: number }>('/stats/uptime'),

  getSkills: () =>
    isStandaloneMode()
      ? localBackend.getSkills()
      : request<Skill[]>('/skills'),

  updateSkill: (id: string, data: Partial<Skill>) =>
    isStandaloneMode()
      ? localBackend.updateSkill(id, data)
      : request<Skill>(`/skills/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  toggleSkill: (id: string) =>
    isStandaloneMode()
      ? localBackend.toggleSkill(id)
      : request<Skill>(`/skills/${id}/toggle`, { method: 'PUT' }),

  createSkill: (data: { name: string; description?: string; systemPrompt?: string; icon?: string }) =>
    isStandaloneMode()
      ? localBackend.createSkill(data)
      : request<Skill>('/skills', { method: 'POST', body: JSON.stringify(data) }),

  getCombos: () =>
    isStandaloneMode()
      ? localBackend.getCombos()
      : request<Combo[]>('/combos'),

  createCombo: (name: string) =>
    isStandaloneMode()
      ? localBackend.createCombo(name)
      : request<Combo>('/combos', { method: 'POST', body: JSON.stringify({ name }) }),

  updateCombo: (id: string, name: string) =>
    isStandaloneMode()
      ? localBackend.updateCombo(id, name)
      : request<Combo>(`/combos/${id}`, { method: 'PUT', body: JSON.stringify({ name }) }),

  deleteCombo: (id: string) =>
    isStandaloneMode()
      ? localBackend.deleteCombo(id)
      : request<void>(`/combos/${id}`, { method: 'DELETE' }),

  addComboItem: (comboId: string, model: string) =>
    isStandaloneMode()
      ? localBackend.addComboItem(comboId, model)
      : request<Combo>(`/combos/${comboId}/items`, { method: 'POST', body: JSON.stringify({ model }) }),

  updateComboItem: (comboId: string, itemId: string, model: string) =>
    isStandaloneMode()
      ? localBackend.updateComboItem(comboId, itemId, model)
      : request<Combo>(`/combos/${comboId}/items/${itemId}`, { method: 'PUT', body: JSON.stringify({ model }) }),

  deleteComboItem: (comboId: string, itemId: string) =>
    isStandaloneMode()
      ? localBackend.deleteComboItem(comboId, itemId)
      : request<Combo>(`/combos/${comboId}/items/${itemId}`, { method: 'DELETE' }),

  reorderComboItems: (comboId: string, itemIds: string[]) =>
    isStandaloneMode()
      ? localBackend.reorderComboItems(comboId, itemIds)
      : request<Combo>(`/combos/${comboId}/items/reorder`, { method: 'PUT', body: JSON.stringify({ items: itemIds }) }),

  getSettings: () =>
    isStandaloneMode()
      ? localBackend.getSettings()
      : request<Settings>('/config/settings'),

  updateSettings: (data: Partial<Settings>) =>
    isStandaloneMode()
      ? localBackend.updateSettings(data)
      : request<Settings>('/config/settings', { method: 'PUT', body: JSON.stringify(data) }),

  getCommunitySkills: () =>
    isStandaloneMode()
      ? localBackend.getCommunitySkills()
      : request<CommunitySkill[]>('/community-skills'),

  installCommunitySkill: (repo: string) =>
    isStandaloneMode()
      ? localBackend.installCommunitySkill(repo)
      : request<Skill>(`/skills/install`, { method: 'POST', body: JSON.stringify({ repo }) }),

  getChats: () =>
    isStandaloneMode()
      ? localBackend.getChats()
      : request<{ id: string; title: string; updatedAt: string }[]>('/chats'),

  createChat: (title?: string) =>
    isStandaloneMode()
      ? localBackend.createChat(title)
      : request<{ id: string }>('/chats', { method: 'POST', body: JSON.stringify({ title: title || 'New Chat' }) }),

  renameChat: (id: string, title: string) =>
    isStandaloneMode()
      ? localBackend.renameChat(id, title)
      : request<any>(`/chats/${id}`, { method: 'PUT', body: JSON.stringify({ title }) }),

  deleteChat: (id: string) =>
    isStandaloneMode()
      ? localBackend.deleteChat(id)
      : request<void>(`/chats/${id}`, { method: 'DELETE' }),

  getChatMessages: (id: string) =>
    isStandaloneMode()
      ? localBackend.getChatMessages(id)
      : request<{ id: string; role: string; content: string }[]>(`/chats/${id}/messages`),
}

export async function* streamChatEvents(
  chatId: string | null,
  messages: ChatRequestMessage[]
): AsyncGenerator<StreamEvent> {
  if (isStandaloneMode()) {
    yield* localBackend.streamChat(chatId, messages)
    return
  }

  const token = localStorage.getItem('token')
  const res = await fetch(apiUrl('/chat/stream'), {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ ...(chatId ? { chatId } : {}), messages }),
  })
  if (!res.ok) {
    yield { type: 'error', error: await res.text() }
    return
  }

  const reader = res.body?.getReader()
  const decoder = new TextDecoder()
  if (!reader) {
    yield { type: 'error', error: 'No response body' }
    return
  }

  let buffer = ''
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
        const json = JSON.parse(data) as StreamEvent
        yield json
      } catch {}
    }
  }
}
