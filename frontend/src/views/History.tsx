import { History as HistoryIcon } from 'lucide-react'
import { HistoryCard } from '../components/HistoryCards'
import type { HistoryEntry } from '../services/api'

export function HistoryView({ entries, busy, error, open, remove, deleting }: {
  entries: HistoryEntry[]
  busy: boolean
  error: string
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: string | null
}) {
  return (
    <div className="stack">
      <header><h1>Historial y Plantillas</h1><p className="muted">Tus conversaciones recientes y respuestas guardadas.</p></header>
      {error && <p className="alert" role="alert">{error}</p>}
      <div className="section-heading"><h2>Conversaciones y respuestas</h2><span className="muted text-sm">{entries.length} {entries.length === 1 ? 'elemento' : 'elementos'}</span></div>
      {busy && <p role="status">Cargando historial…</p>}
      {!busy && !error && !entries.length && <div className="card empty-recent"><HistoryIcon size={20} /><p className="muted">Todavía no hay conversaciones guardadas.</p></div>}
      <div className="history-grid">
        {entries.map((entry) => <HistoryCard key={entry.id} entry={entry} open={open} remove={remove} deleting={entry.id === deleting} />)}
      </div>
    </div>
  )
}
