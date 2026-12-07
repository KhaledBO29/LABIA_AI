import { AudioLines, History, MessageCircle, Settings, ShieldCheck } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { EMPTY_DRAFT } from './content'
import { api, type Draft, type HistoryEntry } from './services/api'
import { Context } from './views/Context'
import { HistoryView } from './views/History'
import { Home } from './views/Home'
import { Results, type ResultData } from './views/Results'

export function App() {
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT)
  const [result, setResult] = useState<ResultData | null>(null)
  const [lastDraft, setLastDraft] = useState<Draft | null>(null)
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [sessions, setSessions] = useState(0)
  const [health, setHealth] = useState<'checking' | 'ok' | 'offline'>('checking')
  const [historyLoading, setHistoryLoading] = useState(true)
  const [historyError, setHistoryError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState<string | null>(null)
  const analysis = useRef<AbortController | null>(null)
  const historyRequest = useRef<AbortController | null>(null)

  async function refreshHistory() {
    historyRequest.current?.abort()
    const controller = new AbortController()
    historyRequest.current = controller
    setHistoryLoading(true)
    setHistoryError('')
    try {
      setEntries(await api.history(50, 0, controller.signal))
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
      setResult({ result: response, mode: input.mode })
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
    setResult({ result: entry.result, mode: entry.mode })
    setLastDraft(null)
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
      void refreshHistory()
    } catch (failure) {
      setHistoryError(failure instanceof Error ? failure.message : 'No se pudo borrar la consulta.')
    } finally {
      setDeleting(null)
    }
  }

  const historyProps = { open, remove, deleting }

  return (
    <div className="shell">
      <header className="topbar">
        <Link to="/" className="brand" aria-label="Labia AI, inicio"><AudioLines size={23} /><span>Labia AI</span></Link>
        <Link className="header-settings" to="/ajustes" aria-label="Ajustes"><Settings size={21} /></Link>
      </header>
      <main id="main" className="page">
        {error && <p className="alert" role="alert">{error}</p>}
        <Routes>
          <Route path="/" element={<Home screenshot={draft.screenshot} attach={(file) => { update({ screenshot: file }); navigate('/contexto') }} history={entries} historyLoading={historyLoading} historyError={historyError} sessions={sessions} {...historyProps} />} />
          <Route path="/contexto" element={<Context draft={draft} update={update} busy={busy} generate={() => void run(draft)} />} />
          <Route path="/resultados" element={<Results data={result} busy={busy} regenerate={lastDraft ? () => void run(lastDraft) : undefined} />} />
          <Route path="/historial" element={<HistoryView entries={entries} busy={historyLoading} error={historyError} {...historyProps} />} />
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
        <NavLink to="/" end><MessageCircle size={20} /> Chat</NavLink>
        <NavLink to="/historial"><History size={20} /> History</NavLink>
        <NavLink to="/ajustes"><Settings size={20} /> Settings</NavLink>
      </nav>
    </div>
  )
}
