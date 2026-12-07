import { Scissors, Undo2 } from 'lucide-react'
import { useState } from 'react'
import type { ReplyOption } from '../services/api'
import { CopyButton } from './CopyButton'

const segmenter = new Intl.Segmenter('es', { granularity: 'sentence' })

export function ReplyCard({ reply, ordinal }: { reply: ReplyOption; ordinal: number }) {
  const [compact, setCompact] = useState(false)
  const complete = reply.suggested_message.trim()
  const lead = segmenter.segment(complete).containing(0)?.segment.trim() ?? complete
  const shorter = lead.length < complete.length
  const message = compact && shorter ? lead : complete
  return (
    <article className={`card reply-card reply-${ordinal % 3}`}>
      <span className="badge"><span className="badge-dot" />{reply.approach}</span>
      <p className="reply-message">«{message}»</p>
      <p className="muted reply-subtext">{reply.subtext}</p>
      <div className="card-actions">
        <button
          type="button" className="action" aria-pressed={compact} disabled={!shorter}
          title={shorter ? undefined : 'Este mensaje tiene una sola frase.'}
          onClick={() => setCompact(!compact)}
        >
          {compact ? <Undo2 size={16} /> : <Scissors size={16} />} {compact ? 'Ver completa' : 'Más corto'}
        </button>
        <CopyButton text={message} />
      </div>
    </article>
  )
}
