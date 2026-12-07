import { ArrowRight, ImagePlus, ShieldCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IMAGE_TYPES } from '../content'
import { HistoryCard } from '../components/HistoryCards'
import type { HistoryEntry } from '../services/api'

interface Props {
  screenshot: File | null
  attach: (file: File) => void
  history: HistoryEntry[]
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: string | null
  historyLoading: boolean
  historyError: string
  sessions: number
}

export function Home({ screenshot, attach, history, open, remove, deleting, historyLoading, historyError, sessions }: Props) {
  return (
    <div className="stack">
      <section className="home-heading">
        <div>
          <h1>Sube la captura<br className="hero-break" /> del chat</h1>
          <p className="muted">WhatsApp, Instagram, Tinder o donde siga la conversación.</p>
        </div>
        <span className="session-badge"><strong>{sessions}</strong> {sessions === 1 ? 'sesión' : 'sesiones'}</span>
      </section>
      <section className="card upload-card">
        <div className="upload-icon"><ImagePlus size={32} strokeWidth={1.6} /></div>
        <h2>{screenshot ? 'Captura adjunta' : 'Añade una captura'}</h2>
        <p className="muted">{screenshot?.name ?? 'PNG, JPG o WebP'}</p>
        <label className="action primary" htmlFor="image-upload">{screenshot ? 'Cambiar captura' : 'Elegir captura'} <ArrowRight size={18} /></label>
        <input
          id="image-upload" className="sr-only" type="file" accept={IMAGE_TYPES}
          onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) attach(file); event.currentTarget.value = '' }}
        />
        <Link className="text-link" to="/contexto">{screenshot ? 'Ir al contexto' : 'Continuar sin captura'}</Link>
      </section>
      <section className="stack recent-section" aria-labelledby="recent-title">
        <div className="section-heading">
          <h2 id="recent-title">Recientes</h2>
          <Link className="text-link" to="/historial">Ver historial <ArrowRight size={15} /></Link>
        </div>
        {historyError && <p className="alert" role="alert">{historyError}</p>}
        {historyLoading && <p role="status">Cargando historial…</p>}
        {!historyLoading && !historyError && history.length === 0 && (
          <div className="card empty-recent"><ShieldCheck size={19} /><p className="muted">Tus sesiones guardadas aparecerán aquí con la vista previa oculta.</p></div>
        )}
        <div className="history-grid">
          {history.slice(0, 3).map((entry) => <HistoryCard key={entry.id} entry={entry} open={open} remove={remove} deleting={deleting === entry.id} />)}
        </div>
      </section>
    </div>
  )
}
