import { History, MessageCircle, Settings, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { EMPTY_DRAFT } from './content'
import { validateFile } from './media'
import { api, type Draft, type HistoryEntry, type ReplyAdjustment } from './services/api'
import { Context } from './views/Context'
import { HistoryView } from './views/History'
import { Home } from './views/Home'
import { Results, type ResultData } from './views/Results'

const HISTORY_PAGE = 50
const FAVORITES_KEY = 'labia-ai-favorite-ids'

function readFavorites(): string[] {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(FAVORITES_KEY) ?? '[]')
    return Array.isArray(stored) ? stored.filter((item): item is string => typeof item === 'string') : []
  } catch { return [] }
}

function AppWorkspace() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [result, setResult] = useState<ResultData | null>(null)
  const [lastDraft, setLastDraft] = useState<Draft | null>(null)
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [hasMore, setHasMore] = useState(false)
  const [saved, setSaved] = useState(readFavorites)
  const [sessions, setSessions] = useState(0)
  const [health, setHealth] = useState<'checking' | 'ok' | 'offline'>('checking')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const analysis = useRef<AbortController | null>(null)
  const historyRequest = useRef<AbortController | null>(null)

  async function refreshHistory(offset = 0) {
    if (!import.meta.env.DEV) {
      setEntries([])
      setHasMore(false)
      setHistoryLoading(false)
      setHistoryError('')
      return
    }
    historyRequest.current?.abort()
    const controller = new AbortController()
    historyRequest.current = controller
    setHistoryLoading(true)
    setHistoryError('')
    try {
      const page = await api.history(HISTORY_PAGE, offset, controller.signal)
      if (controller.signal.aborted) return
      setHasMore(page.length === HISTORY_PAGE)
      setEntries((previous) => offset ? [...previous, ...page.filter((entry) => !previous.some(({ id }) => id === entry.id))] : page)
    } catch {
      if (!controller.signal.aborted) setHistoryError('No pudimos cargar tu historial.')
    } finally {
      if (!controller.signal.aborted) setHistoryLoading(false)
    }
  }

  useEffect(() => {
    const controller = new AbortController()
    void api.health(controller.signal).then(() => setHealth('ok'), () => {
      if (!controller.signal.aborted) setHealth('offline')
    })
    void refreshHistory()
    return () => {
      controller.abort()
      historyRequest.current?.abort()
      analysis.current?.abort()
    }
  }, [])

  useEffect(() => { window.scrollTo(0, 0) }, [pathname])

  useEffect(() => {
    try { localStorage.setItem(FAVORITES_KEY, JSON.stringify(saved)) } catch { /* Favoritos disponibles durante la sesión. */ }
  }, [saved])

  const attachScreenshot = useCallback((files: File | File[]) => {
    if (analysis.current) return
    const incoming = Array.isArray(files) ? files : [files]
    const issue = incoming.map((file) => validateFile(file, 'screenshot')).find(Boolean) ?? ''
    setError(issue)
    if (issue) return
    const unique = incoming.filter((file, index) =>
      !draft.screenshots.some((item) => item.name === file.name && item.size === file.size)
      && incoming.findIndex((item) => item.name === file.name && item.size === file.size) === index,
    )
    if (draft.screenshots.length + unique.length > 5) {
      setError('Puedes adjuntar hasta cinco capturas por consulta.')
      return
    }
    setDraft((previous) => ({ ...previous, screenshots: [...previous.screenshots, ...unique] }))
    navigate('/contexto')
  }, [draft.screenshots, navigate])

  useEffect(() => {
    if (pathname !== '/' && pathname !== '/contexto') return
    function paste(event: ClipboardEvent) {
      const image = [...(event.clipboardData?.items ?? [])].find((item) => item.kind === 'file' && item.type.startsWith('image/'))
      const file = image?.getAsFile()
      if (!file || analysis.current) return
      event.preventDefault()
      attachScreenshot(file)
    }
    window.addEventListener('paste', paste)
    return () => window.removeEventListener('paste', paste)
  }, [attachScreenshot, pathname])

  function update(fields: Partial<Draft>) {
    setDraft((previous) => ({ ...previous, ...fields }))
  }

  async function run(input: Draft) {
    if (analysis.current || !(input.text.trim() || input.screenshots.length || input.audio)) return
    const controller = new AbortController()
    analysis.current = controller
    setBusy(true)
    setError('')
    try {
      const response = await api.analyze(input, controller.signal)
      setResult({ result: response, mode: input.mode, intensity: input.intensity })
      setLastDraft(input)
      setSessions((count) => count + 1)
      navigate('/resultados')
      if (!input.ephemeral) void refreshHistory()
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'No se pudo generar la respuesta.')
    } finally {
      analysis.current = null
      setBusy(false)
    }
  }

  async function adjustReply(index: number, kind: ReplyAdjustment) {
    const source = result?.result.replies[index]
    if (analysis.current || !lastDraft || !source) return
    const controller = new AbortController()
    analysis.current = controller
    setBusy(true)
    setError('')
    try {
      const updated = await api.analyze(lastDraft, controller.signal, {
        kind,
        target: source.suggested_message,
      })
      const replacement = updated.replies[0]
      if (!replacement) throw new Error('No recibimos una nueva versión de la respuesta.')
      setResult((previous) => previous ? {
        ...previous,
        result: {
          ...previous.result,
          replies: previous.result.replies.map((reply, current) => current === index ? replacement : reply),
          analysis: updated.analysis ?? previous.result.analysis,
          warnings: updated.warnings ?? previous.result.warnings,
        },
      } : previous)
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : 'No se pudo ajustar la respuesta.')
    } finally {
      analysis.current = null
      setBusy(false)
    }
  }

  function open(entry: HistoryEntry) {
    setResult({ result: entry.result, mode: entry.mode, intensity: entry.intensity })
    const text = [entry.text, entry.result.chat_transcription, entry.result.audio_context_summary].filter(Boolean).join('\n\n').slice(0, 4000)
    const preferences = entry.result.preferences
    setLastDraft(text.trim() ? {
      ...EMPTY_DRAFT,
      text,
      mode: entry.mode,
      intensity: preferences?.intensity ?? entry.intensity,
      relationshipIntent: preferences?.relationship_intent ?? EMPTY_DRAFT.relationshipIntent,
      customIntent: preferences?.custom_intent ?? '',
      preferredTone: preferences?.preferred_tone ?? EMPTY_DRAFT.preferredTone,
      relationshipStage: preferences?.relationship_stage ?? EMPTY_DRAFT.relationshipStage,
      ageStatus: preferences?.age_status ?? EMPTY_DRAFT.ageStatus,
      ephemeral: draft.ephemeral,
    } : null)
    setError('')
    navigate('/resultados')
  }

  async function remove(id: string) {
    if (deleting) return
    setDeleting(id)
    setHistoryError('')
    try {
      await api.deleteHistory(id)
      setEntries((previous) => previous.filter((entry) => entry.id !== id))
      setSaved((previous) => previous.filter((favorite) => favorite !== id))
      void refreshHistory()
    } catch (failure) {
      setHistoryError(failure instanceof Error ? failure.message : 'No se pudo borrar la consulta.')
    } finally {
      setDeleting(null)
    }
  }

  const historyProps = { open, remove, deleting }
  const toggleSaved = (id: string) => setSaved((previous) => previous.includes(id) ? previous.filter((favorite) => favorite !== id) : [...previous, id])

  return (
    <div className="shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand-mark" aria-label="Labia AI, inicio"><img src={`${import.meta.env.BASE_URL}labia-mark.png`} alt="" width={40} height={40} /></Link>
          <Link to="/" className="brand-title">Labia AI</Link>
          <Link className="header-settings" to="/ajustes" aria-label="Ajustes"><Settings size={21} /></Link>
        </div>
      </header>
      <main id="main" className="page">
        {error && <p className="alert" role="alert">{error}</p>}
        <Routes>
          <Route path="/" element={<Home screenshot={draft.screenshots[0] ?? null} screenshotCount={draft.screenshots.length} attach={attachScreenshot} history={entries} historyLoading={historyLoading} historyError={historyError} historyEnabled={import.meta.env.DEV} sessions={sessions} {...historyProps} />} />
          <Route path="/contexto" element={<Context draft={draft} update={update} busy={busy} generate={() => void run(draft)} onError={setError} />} />
          <Route path="/resultados" element={<Results data={result} busy={busy} adjustReply={adjustReply} regenerate={lastDraft ? () => void run({ ...lastDraft, ephemeral: lastDraft.ephemeral || draft.ephemeral }) : undefined} />} />
          <Route path="/historial" element={import.meta.env.DEV ? <HistoryView entries={entries} busy={historyLoading} error={historyError} saved={saved} toggleSaved={toggleSaved} more={hasMore ? () => void refreshHistory(entries.length) : undefined} {...historyProps} /> : <Navigate to="/" replace />} />
          <Route path="/ajustes" element={
            <div className="stack">
              <header><h1>Ajustes</h1><p className="muted">Privacidad y estado de conexión.</p></header>
              <label className="card privacy-toggle">
                <ShieldCheck size={20} />
                <span><strong>Modo privado</strong><small>{import.meta.env.DEV ? 'Las consultas privadas se omiten del historial.' : 'Las consultas de la versión pública no se guardan.'}</small></span>
                {import.meta.env.DEV && <input type="checkbox" checked={draft.ephemeral} disabled={busy} onChange={(event) => update({ ephemeral: event.target.checked })} />}
              </label>
              <div className="card"><h2>Conexión con la API</h2><p className="muted" role="status">{health === 'ok' ? 'Conectada' : health === 'offline' ? 'Sin conexión' : 'Comprobando…'}</p></div>
            </div>
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className={`bottom-nav ${import.meta.env.DEV ? '' : 'bottom-nav-public'}`} aria-label="Navegación principal">
        <NavLink to="/" end className={pathname === '/' || pathname === '/contexto' || pathname === '/resultados' ? 'active' : undefined}><MessageCircle size={20} /> Chat</NavLink>
        {import.meta.env.DEV && <NavLink to="/historial"><History size={20} /> History</NavLink>}
        <NavLink to="/ajustes"><Settings size={20} /> Settings</NavLink>
      </nav>
    </div>
  )
}

export function App() {
  return <AppWorkspace />
}
