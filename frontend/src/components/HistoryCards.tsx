import { ArrowRight, Eye, EyeOff, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { modeDetails } from '../content'
import type { HistoryEntry } from '../services/api'

const dateLabel = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })

export function HistoryCard({
  entry, open, remove, deleting,
}: {
  entry: HistoryEntry
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: boolean
}) {
  const [visible, setVisible] = useState(false)
  return (
    <article className="card history-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`badge badge-${entry.mode}`}>{modeDetails(entry.mode).badge}</span>
        <time className="muted text-xs" dateTime={entry.created_at}>{dateLabel.format(new Date(entry.created_at))}</time>
      </div>
      <div className={`history-preview ${visible ? '' : 'history-preview-hidden'}`}>
        {visible ? <p>«{entry.result.replies[0]?.suggested_message}»</p> : (
          <div className="privacy-preview"><ShieldCheck size={17} /> <span>Vista protegida</span></div>
        )}
      </div>
      <div className="card-actions">
        <button type="button" className="action" onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={16} /> : <Eye size={16} />} {visible ? 'Ocultar' : 'Mostrar'}
        </button>
        <button type="button" className="action" onClick={() => open(entry)}>Abrir <ArrowRight size={16} /></button>
        <button type="button" className="action danger" disabled={deleting} onClick={() => remove(entry.id)}>
          <Trash2 size={16} /> {deleting ? 'Borrando…' : 'Borrar'}
        </button>
      </div>
    </article>
  )
}
