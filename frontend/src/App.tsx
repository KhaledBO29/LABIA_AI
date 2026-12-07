import { History, MessageCircle, Settings, ShieldCheck } from 'lucide-react'
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { EMPTY_DRAFT } from './content'
import { validateFile } from './media'
import { api, type Draft, type HistoryEntry } from './services/api'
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

  const attachScreenshot = useCallback((file: File) => {
    if (analysis.current) return
    const issue = validateFile(file, 'screenshot')
    setError(issue)
    if (issue) return
    setDraft((previous) => ({ ...previous, screenshot: file }))
    navigate('/contexto')
  }, [navigate])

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
    if (analysis.current || !(input.text.trim() || input.screenshot || input.audio)) return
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

  function open(entry: HistoryEntry) {
    setResult({ result: entry.result, mode: entry.mode, intensity: entry.intensity })
    const text = [entry.text, entry.result.chat_transcription, entry.result.audio_context_summary].filter(Boolean).join('\n\n').slice(0, 4000)
    setLastDraft(text.trim() ? { ...EMPTY_DRAFT, text, mode: entry.mode, intensity: entry.intensity, ephemeral: draft.ephemeral } : null)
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
          <Route path="/" element={<Home screenshot={draft.screenshot} attach={attachScreenshot} history={entries} historyLoading={historyLoading} historyError={historyError} sessions={sessions} {...historyProps} />} />
          <Route path="/contexto" element={<Context draft={draft} update={update} busy={busy} generate={() => void run(draft)} onError={setError} />} />
          <Route path="/resultados" element={<Results data={result} busy={busy} regenerate={lastDraft ? () => void run({ ...lastDraft, ephemeral: lastDraft.ephemeral || draft.ephemeral }) : undefined} />} />
          <Route path="/historial" element={<HistoryView entries={entries} busy={historyLoading} error={historyError} saved={saved} toggleSaved={toggleSaved} more={hasMore ? () => void refreshHistory(entries.length) : undefined} {...historyProps} />} />
          <Route path="/ajustes" element={
            <div className="stack">
              <header><h1>Ajustes</h1><p className="muted">Privacidad y estado de conexión.</p></header>
              <label className="card privacy-toggle">
                <ShieldCheck size={20} />
                <span><strong>Modo privado</strong><small>Las consultas privadas se omiten del historial.</small></span>
                <input type="checkbox" checked={draft.ephemeral} disabled={busy} onChange={(event) => update({ ephemeral: event.target.checked })} />
              </label>
              <div className="card"><h2>Conexión con la API</h2><p className="muted" role="status">{health === 'ok' ? 'Conectada' : health === 'offline' ? 'Sin conexión' : 'Comprobando…'}</p></div>
            </div>
          } />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <nav className="bottom-nav" aria-label="Navegación principal">
        <NavLink to="/" end className={pathname === '/' || pathname === '/contexto' || pathname === '/resultados' ? 'active' : undefined}><MessageCircle size={20} /> Chat</NavLink>
        <NavLink to="/historial"><History size={20} /> History</NavLink>
        <NavLink to="/ajustes"><Settings size={20} /> Settings</NavLink>
      </nav>
    </div>
  )
}

export function App() {
  const [authenticated, setAuthenticated] = useState(() =>
    import.meta.env.DEV || Boolean(sessionStorage.getItem('labia-ai-access-token')),
  )
  const [password, setPassword] = useState('')
  const [loginError, setLoginError] = useState('')
  const [loginBusy, setLoginBusy] = useState(false)

  useEffect(() => {
    const expireSession = () => {
      setAuthenticated(false)
      setLoginError('La sesión venció. Ingresa la contraseña otra vez.')
    }
    window.addEventListener('labia-auth-required', expireSession)
    return () => window.removeEventListener('labia-auth-required', expireSession)
  }, [])

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoginBusy(true)
    setLoginError('')
    try {
      await api.login(password)
      setPassword('')
      setAuthenticated(true)
    } catch (failure) {
      setLoginError(failure instanceof Error ? failure.message : 'No se pudo iniciar sesión.')
    } finally {
      setLoginBusy(false)
    }
  }

  if (!authenticated) {
    return (
      <main className="auth-screen">
        <form className="card auth-card" onSubmit={signIn}>
          <h1>Labia AI</h1>
          <p className="muted">Ingresa la contraseña de acceso para continuar.</p>
          <label>
            <span>Contraseña</span>
            <input autoComplete="current-password" autoFocus required type="password" value={password} onChange={(event) => setPassword(event.target.value)} />
          </label>
          {loginError && <p className="alert" role="alert">{loginError}</p>}
          <button className="action primary auth-submit" disabled={loginBusy} type="submit">{loginBusy ? 'Ingresando…' : 'Entrar'}</button>
        </form>
      </main>
    )
  }

  return <AppWorkspace />
}
