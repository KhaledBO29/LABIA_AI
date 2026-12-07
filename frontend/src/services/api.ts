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

const baseUrl = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000').replace(/\/+$/, '')

export class ApiError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message)
  }
}

async function request(path: string, init?: RequestInit) {
  let response: Response
  try {
    response = await fetch(`${baseUrl}/api/v1${path}`, { cache: 'no-store', ...init })
  } catch (error) {
    if (init?.signal?.aborted) throw error
    throw new Error('No pudimos conectar con Labia AI. Revisa que el servidor esté disponible.')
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
  async health(signal?: AbortSignal): Promise<{ status: 'ok' }> {
    return (await request('/health', { signal })).json()
  },
  async analyze(draft: Draft, signal?: AbortSignal): Promise<AnalysisResponse> {
    const body = new FormData()
    body.append('mode', draft.mode)
    body.append('intensity', draft.intensity)
    body.append('ephemeral', String(draft.ephemeral))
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
