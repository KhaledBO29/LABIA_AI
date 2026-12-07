import { ArrowRight, Bookmark, Eye, EyeOff, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { modeDetails } from '../content'
import type { HistoryEntry } from '../services/api'
import { CopyButton } from './CopyButton'

const dateLabel = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })
const timeLabel = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })

function displayDate(value: string) {
  const date = new Date(value)
  const today = new Date()
  if (date.toDateString() === today.toDateString()) return `Hoy, ${timeLabel.format(date)}`
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  if (date.toDateString() === yesterday.toDateString()) return `Ayer, ${timeLabel.format(date)}`
  return dateLabel.format(date)
}

export function HistoryCard({
  entry, open, remove, deleting, saved, toggleSaved,
}: {
  entry: HistoryEntry
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: boolean
  saved?: boolean
  toggleSaved?: (id: string) => void
}) {
  const [visible, setVisible] = useState(false)
  const reply = entry.result.replies[0]
  return (
    <article className="card history-card">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`badge badge-${entry.mode}`}><span className="badge-dot" />{modeDetails(entry.mode).badge}</span>
        <time className="muted text-xs" dateTime={entry.created_at}>{displayDate(entry.created_at)}</time>
      </div>
      <div className={`history-preview ${visible ? '' : 'history-preview-hidden'}`}>
        {visible && reply ? <p>«{reply.suggested_message}»</p> : (
          <div className="privacy-preview">
            <div className="privacy-lines" aria-hidden="true"><i /><i /></div>
            <span><ShieldCheck size={17} /> Vista protegida</span>
          </div>
        )}
      </div>
      <div className="card-actions history-actions">
        <button type="button" className="icon-button" aria-label={visible ? 'Ocultar vista previa' : 'Mostrar vista previa'} onClick={() => setVisible(!visible)}>
          {visible ? <EyeOff size={17} /> : <Eye size={17} />}
        </button>
        {toggleSaved && <button type="button" className="icon-button bookmark" aria-label="Guardar en favoritos" aria-pressed={saved} onClick={() => toggleSaved(entry.id)}><Bookmark size={16} fill={saved ? 'currentColor' : 'none'} /></button>}
        {reply && toggleSaved && <CopyButton text={reply.suggested_message} />}
        <button type="button" className="action history-open" onClick={() => open(entry)}>Abrir <ArrowRight size={16} /></button>
        <button type="button" className="action danger" disabled={deleting} onClick={() => remove(entry.id)}>
          <Trash2 size={16} /> {deleting ? 'Borrando…' : 'Borrar'}
        </button>
      </div>
    </article>
  )
}
