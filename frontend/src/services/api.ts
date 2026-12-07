export type Mode = 'ligue' | 'reclamo' | 'limite' | 'humor'
export type Intensity = 'tranquilo' | 'normal' | 'directo' | 'casual' | 'sutil' | 'jugueton' | 'coqueto' | 'atrevido'
export type RelationshipIntent = 'divertirse' | 'conocer' | 'seria' | 'cita' | 'casual_adultos' | 'amistad_derechos_adultos' | 'amistad' | 'recuperar_conexion' | 'resolver_malentendido' | 'no_se' | 'otro'
export type PreferredTone = 'automatico' | 'natural' | 'divertido' | 'coqueto' | 'romantico' | 'misterioso' | 'directo' | 'seguro' | 'atrevido' | 'casual' | 'empatico' | 'serio'
export type RelationshipStage = 'desconocida' | 'conociendose' | 'amistad' | 'saliendo' | 'relacion'
export type AgeStatus = 'desconocida' | 'ambos_adultos'

export interface Draft {
  mode: Mode
  intensity: Intensity
  relationshipIntent: RelationshipIntent
  customIntent: string
  preferredTone: PreferredTone
  relationshipStage: RelationshipStage
  ageStatus: AgeStatus
  text: string
  ephemeral: boolean
  screenshots: File[]
  audio: File | null
}

export interface ReplyOption {
  approach: string
  suggested_message: string
  subtext: string
  tone?: string | null
  intensity?: Intensity | null
  context_references?: string[]
}
export type ReplyAdjustment = 'shorter' | 'natural' | 'funny' | 'tone' | 'regenerate'

export interface ConversationAnalysis {
  summary: string
  last_received_message: string | null
  current_topic: string | null
  observed_tone: string | null
  relevant_signals: string[]
  uncertainties: string[]
  missing_context: string[]
  clarification_required: boolean
  clarification_questions: string[]
  safety_flags: string[]
}

export interface AnalysisResponse {
  chat_transcription: string | null
  audio_context_summary: string | null
  replies: ReplyOption[]
  analysis?: ConversationAnalysis | null
  preferences?: {
    relationship_intent: RelationshipIntent
    custom_intent: string | null
    preferred_tone: PreferredTone
    intensity: Intensity
    relationship_stage: RelationshipStage
    age_status: AgeStatus
  } | null
  warnings?: string[]
  requires_clarification?: boolean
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
  async analyze(draft: Draft, signal?: AbortSignal, adjustment?: { kind: ReplyAdjustment; target: string }): Promise<AnalysisResponse> {
    const body = new FormData()
    body.append('mode', draft.mode)
    body.append('intensity', draft.intensity)
    body.append('relationship_intent', draft.relationshipIntent)
    body.append('custom_intent', draft.customIntent)
    body.append('preferred_tone', draft.preferredTone)
    body.append('relationship_stage', draft.relationshipStage)
    body.append('age_status', draft.ageStatus)
    if (adjustment) {
      body.append('reply_adjustment', adjustment.kind)
      body.append('target_reply', adjustment.target)
    }
    body.append('ephemeral', String(import.meta.env.DEV ? draft.ephemeral : true))
    if (draft.text.trim()) body.append('text', draft.text.trim())
    for (const screenshot of draft.screenshots) body.append('screenshots', screenshot)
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
