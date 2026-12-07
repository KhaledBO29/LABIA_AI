import { ArrowRight, Clipboard, ImagePlus, ShieldCheck, Zap } from 'lucide-react'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { IMAGE_TYPES } from '../content'
import { HistoryCard } from '../components/HistoryCards'
import { SkeletonCards } from '../components/SkeletonCards'
import { useObjectUrl } from '../hooks/useObjectUrl'
import type { HistoryEntry } from '../services/api'

interface Props {
  screenshot: File | null
  screenshotCount: number
  attach: (files: File | File[]) => void
  history: HistoryEntry[]
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: string | null
  historyLoading: boolean
  historyError: string
  historyEnabled: boolean
  sessions: number
}

export function Home({ screenshot, screenshotCount, attach, history, open, remove, deleting, historyLoading, historyError, historyEnabled, sessions }: Props) {
  const preview = useObjectUrl(screenshot)
  const [dragged, setDragged] = useState(false)
  const depth = useRef(0)
  const picker = useRef<HTMLInputElement>(null)
  return (
    <div className="stack">
      <section className="home-heading">
        <div>
          <h1>Sube la captura<br className="hero-break" /> <span className="gradient-text">del chat</span></h1>
          <p className="muted">WhatsApp, Instagram, Tinder o donde siga la conversación.</p>
        </div>
        <span className="session-badge" title="Análisis completados durante esta sesión del navegador"><Zap size={14} /><strong>{sessions}</strong> {sessions === 1 ? 'sesión' : 'sesiones'}</span>
      </section>
      <section
        className={`card upload-card ${dragged ? 'is-dragged' : ''}`}
        onDragEnter={(event) => {
          if (!event.dataTransfer.types.includes('Files')) return
          event.preventDefault(); depth.current += 1; setDragged(true)
        }}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); event.dataTransfer.dropEffect = 'copy' }
        }}
        onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (!depth.current) setDragged(false) }}
        onDrop={(event) => {
          event.preventDefault(); depth.current = 0; setDragged(false)
          const files = [...event.dataTransfer.files]
          if (files.length) attach(files)
        }}
      >
        {preview ? <img className="upload-preview" src={preview} alt="Vista previa de la captura" />
          : <div className="upload-icon"><ImagePlus size={32} strokeWidth={1.6} /></div>}
        <h2>{screenshot ? 'Captura adjunta' : 'Añade una captura'}</h2>
        <p className="muted">{screenshotCount ? `${screenshotCount} captura${screenshotCount === 1 ? '' : 's'} adjunta${screenshotCount === 1 ? '' : 's'}` : 'Arrastra hasta cinco capturas PNG, JPG o WebP'}</p>
        <button type="button" className="action primary" onClick={() => picker.current?.click()}>{screenshot ? 'Añadir capturas' : 'Elegir capturas'} <ArrowRight size={18} /></button>
        <input
          ref={picker} id="image-upload" hidden type="file" accept={IMAGE_TYPES} multiple
          onChange={(event) => { const files = [...(event.currentTarget.files ?? [])]; if (files.length) attach(files); event.currentTarget.value = '' }}
        />
        {!screenshot && <p className="paste-hint muted"><Clipboard size={15} /> También puedes pegarla con <kbd>Ctrl</kbd> + <kbd>V</kbd></p>}
        <Link className="text-link" to="/contexto">{screenshot ? 'Ir al contexto' : 'Continuar sin captura'}</Link>
      </section>
      {historyEnabled && <section className="stack recent-section" aria-labelledby="recent-title">
        <div className="section-heading">
          <h2 id="recent-title">Recientes</h2>
          <Link className="text-link" to="/historial">Ver historial <ArrowRight size={15} /></Link>
        </div>
        {historyError && <p className="alert" role="alert">{historyError}</p>}
        {historyLoading && <SkeletonCards label="Cargando historial" />}
        {!historyLoading && !historyError && history.length === 0 && (
          <div className="card empty-recent"><ShieldCheck size={19} /><p className="muted">Tus sesiones guardadas aparecerán aquí con la vista previa oculta.</p></div>
        )}
        <div className="history-grid">
          {history.slice(0, 3).map((entry) => <HistoryCard key={entry.id} entry={entry} open={open} remove={remove} deleting={deleting === entry.id} />)}
        </div>
      </section>}
    </div>
  )
}
