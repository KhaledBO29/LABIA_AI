import { Laugh, RefreshCw, Scissors, SlidersHorizontal, WandSparkles } from 'lucide-react'
import type { ReplyAdjustment, ReplyOption } from '../services/api'
import { CopyButton } from './CopyButton'

export function ReplyCard({ reply, ordinal, adjust, busy = false }: {
  reply: ReplyOption
  ordinal: number
  adjust?: (ordinal: number, kind: ReplyAdjustment) => void
  busy?: boolean
}) {
  return (
    <article className={`card reply-card reply-${ordinal % 3}`}>
      <span className="badge"><span className="badge-dot" />{reply.approach}</span>
      <p className="reply-message">&laquo;{reply.suggested_message.trim()}&raquo;</p>
      <p className="muted reply-subtext">{reply.subtext}</p>
      {reply.context_references && reply.context_references.length > 0 && <p className="muted reply-references">Basada en: {reply.context_references.join(' · ')}</p>}
      {(reply.tone || reply.intensity) && <small className="muted">{[reply.tone, reply.intensity].filter(Boolean).join(' · ')}</small>}
      <div className="card-actions">
        {adjust && <>
          <button type="button" className="action" disabled={busy} onClick={() => adjust(ordinal, 'shorter')}><Scissors size={16} /> M&aacute;s corto</button>
          <button type="button" className="action" disabled={busy} onClick={() => adjust(ordinal, 'natural')}><WandSparkles size={16} /> M&aacute;s natural</button>
          <button type="button" className="action" disabled={busy} onClick={() => adjust(ordinal, 'funny')}><Laugh size={16} /> M&aacute;s divertido</button>
          <button type="button" className="action" disabled={busy} onClick={() => adjust(ordinal, 'tone')}><SlidersHorizontal size={16} /> Ajustar tono</button>
          <button type="button" className="action" disabled={busy} onClick={() => adjust(ordinal, 'regenerate')}><RefreshCw size={16} /> Regenerar</button>
        </>}
        <CopyButton text={reply.suggested_message} />
      </div>
    </article>
  )
}
