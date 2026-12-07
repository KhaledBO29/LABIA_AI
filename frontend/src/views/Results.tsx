import { ArrowLeft, RefreshCw } from 'lucide-react'
import { Link } from 'react-router-dom'
import { modeDetails } from '../content'
import type { AnalysisResponse, Mode } from '../services/api'

export interface ResultData {
  result: AnalysisResponse
  mode: Mode
}

export function Results({ data, regenerate, busy }: { data: ResultData | null; regenerate?: () => void; busy: boolean }) {
  if (!data) return <section className="card stack"><h1>Mejores respuestas</h1><p className="muted">Aún no has generado respuestas.</p><Link className="action" to="/contexto">Añadir contexto</Link></section>
  return (
    <div className="stack">
      <Link className="back-link" to="/contexto"><ArrowLeft size={17} /> Contexto</Link>
      <header className="section-heading results-heading">
        <h1>Mejores respuestas</h1>
        <span className={`badge badge-${data.mode}`}>{modeDetails(data.mode).label}</span>
      </header>
      <div className="reply-grid">
        {data.result.replies.map((reply, index) => (
          <article className="card reply-card" key={`${index}-${reply.approach}`}>
            <span className="badge">{reply.approach}</span>
            <p className="reply-message">«{reply.suggested_message}»</p>
            <p className="muted">{reply.subtext}</p>
          </article>
        ))}
      </div>
      {regenerate && <button type="button" className="action regenerate" disabled={busy} onClick={regenerate}><RefreshCw size={17} /> {busy ? 'Generando…' : 'Volver a generar'}</button>}
    </div>
  )
}
