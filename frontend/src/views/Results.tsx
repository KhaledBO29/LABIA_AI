import { ArrowLeft, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { INTENSITIES, modeDetails } from '../content'
import { ReplyCard } from '../components/ReplyCard'
import { SkeletonCards } from '../components/SkeletonCards'
import type { AnalysisResponse, Intensity, Mode } from '../services/api'

export interface ResultData {
  result: AnalysisResponse
  mode: Mode
  intensity: Intensity
}

export function Results({ data, regenerate, busy }: { data: ResultData | null; regenerate?: () => void; busy: boolean }) {
  if (!data) return <section className="card stack"><h1>Mejores respuestas</h1><p className="muted">Aún no has generado respuestas.</p><Link className="action" to="/contexto">Añadir contexto</Link></section>
  const tone = INTENSITIES.find(({ value }) => value === data.intensity)?.label
  return (
    <div className="stack">
      <Link className="back-link" to="/contexto"><ArrowLeft size={17} /> Contexto</Link>
      <header className="section-heading results-heading">
        <h1>Mejores respuestas</h1>
        <span className={`badge badge-${data.mode}`}><span className="badge-dot" />{modeDetails(data.mode).label}{tone && ` · ${tone}`}</span>
      </header>
      {busy ? <SkeletonCards label="Generando nuevas respuestas" count={3} /> : <div className="reply-grid">
        {data.result.replies.map((reply, index) => (
          <ReplyCard reply={reply} ordinal={index} key={`${index}-${reply.suggested_message}`} />
        ))}
      </div>}
      {regenerate && <button type="button" className="action regenerate" disabled={busy} onClick={regenerate}><RefreshCw size={17} /> {busy ? 'Generando…' : 'Volver a generar'}</button>}
      {(data.result.chat_transcription || data.result.audio_context_summary) && (
        <details className="card detected-context">
          <summary>Ver contexto detectado</summary>
          {data.result.chat_transcription && <><h2>Chat transcrito</h2><p>{data.result.chat_transcription}</p></>}
          {data.result.audio_context_summary && <><h2>Resumen de audio</h2><p>{data.result.audio_context_summary}</p></>}
        </details>
      )}
    </div>
  )
}
