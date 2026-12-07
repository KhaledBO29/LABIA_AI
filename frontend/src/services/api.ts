export type Mode = 'ligue' | 'reclamo' | 'limite' | 'humor'
export type Intensity = 'tranquilo' | 'normal' | 'directo'

export interface Draft {
  mode: Mode
  intensity: Intensity
  text: string
  ephemeral: boolean
  screenshot: File | null
  audio: File | null
}

export interface ReplyOption {
  approach: string
  suggested_message: string
  subtext: string
}

export interface AnalysisResponse {
  chat_transcription: string | null
  audio_context_summary: string | null
  replies: ReplyOption[]
}

export interface HistoryEntry {
  id: string
  created_at: string
  mode: Mode
  intensity: Intensity
  text: string | null
  result: AnalysisResponse
}

const baseUrl = (
  import.meta.env.VITE_API_BASE_URL ?? (import.meta.env.DEV ? 'http://localhost:8000' : '')
).replace(/\/+$/, '')
const TOKEN_KEY = 'labia-ai-access-token'

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

async function request(path: string, init?: RequestInit) {
  let response: Response
  const headers = new Headers(init?.headers)
  const token = sessionStorage.getItem(TOKEN_KEY)
  if (token && path !== '/auth/login') headers.set('Authorization', `Bearer ${token}`)
  try {
    response = await fetch(`${baseUrl}/api/v1${path}`, { ...init, cache: 'no-store', headers })
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error('No pudimos conectar con Labia AI. Revisa que el servidor esté disponible.')
  }

  if (response.status === 401 && token) {
    sessionStorage.removeItem(TOKEN_KEY)
    window.dispatchEvent(new Event('labia-auth-required'))
  }
  if (!response.ok) {
    const error: { detail?: unknown } | null = await response.json().catch(() => null)
    throw new ApiError(
      response.status,
      typeof error?.detail === 'string' ? error.detail : 'La solicitud no se pudo completar.',
    )
  }
  return response
}

export const api = {
  async login(password: string): Promise<void> {
    const response = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    })
    const body = await response.json() as { access_token: string }
    sessionStorage.setItem(TOKEN_KEY, body.access_token)
  },
  async health(signal?: AbortSignal): Promise<{ status: 'ok' }> {
    return (await request('/health', { signal })).json()
  },
  async analyze(draft: Draft, signal?: AbortSignal): Promise<AnalysisResponse> {
    const body = new FormData()
    body.append('mode', draft.mode)
    body.append('intensity', draft.intensity)
    body.append('ephemeral', String(import.meta.env.DEV ? draft.ephemeral : true))
    if (draft.text.trim()) body.append('text', draft.text.trim())
    if (draft.screenshot) body.append('screenshot', draft.screenshot)
    if (draft.audio) body.append('audio', draft.audio)
    return (await request('/analyze', { method: 'POST', body, signal })).json()
  },
  async history(limit = 50, offset = 0, signal?: AbortSignal): Promise<HistoryEntry[]> {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) })
    return (await request(`/history?${params}`, { signal })).json()
  },
  async deleteHistory(id: string): Promise<void> {
    await request(`/history/${encodeURIComponent(id)}`, { method: 'DELETE' })
  },
}
