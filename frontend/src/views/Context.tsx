import { ArrowLeft, ImageIcon, ShieldCheck, Sparkles, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { INTENSITIES, MODES } from '../content'
import { VoiceInput } from '../components/VoiceInput'
import { SkeletonCards } from '../components/SkeletonCards'
import { useObjectUrl } from '../hooks/useObjectUrl'
import { validateFile } from '../media'
import type { Draft } from '../services/api'

interface Props {
  draft: Draft
  update: (update: Partial<Draft>) => void
  busy: boolean
  generate: () => void
  onError: (message: string) => void
}

export function Context({ draft, update, busy, generate, onError }: Props) {
  const screenshot = useObjectUrl(draft.screenshot)
  const [recording, setRecording] = useState(false)
  const ready = Boolean(draft.screenshot || draft.audio || draft.text.trim())

  function attachAudio(audio: File) {
    const error = validateFile(audio, 'audio')
    onError(error)
    if (!error) update({ audio })
  }

  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); if (ready && !recording && !busy) generate() }}>
      <Link className="back-link" to="/"><ArrowLeft size={17} /> Inicio</Link>
      <header>
        <h1>Contexto del chat</h1>
        <p className="muted">Añade lo que pasó y elige cómo quieres responder.</p>
      </header>
      <div className="context-grid">
        <div className="stack">
          <section className="card capture-strip">
            {screenshot ? <img className="capture-thumb" src={screenshot} alt="Captura adjunta" />
              : <div className="capture-thumb"><ImageIcon size={23} /></div>}
            <div><h2>Captura del chat</h2><p className="muted">{draft.screenshot?.name || 'Sin captura adjunta'}</p></div>
            <Link className="text-link" to="/">{draft.screenshot ? 'Cambiar' : 'Añadir'}</Link>
            {draft.screenshot && <button type="button" className="icon-button" disabled={busy} aria-label="Quitar captura" onClick={() => update({ screenshot: null })}><X size={18} /></button>}
          </section>
          <VoiceInput file={draft.audio} attach={attachAudio} clear={() => update({ audio: null })} onError={onError} busy={busy} setRecording={setRecording} />
          <label className="card stack">
            <strong>Contexto escrito</strong>
            <textarea className="field" value={draft.text} maxLength={4000} rows={4} disabled={busy}
              placeholder="¿Qué pasó? ¿Qué quieres decirle?" onChange={(event) => update({ text: event.target.value })} />
          </label>
        </div>
        <div className="stack context-controls">
          <section className="card stack">
            <h2>Elige tu vibra</h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Vibra">
              {MODES.map(({ value, label, icon: Icon }) => (
                <button key={value} className="chip" type="button" disabled={busy} aria-pressed={draft.mode === value} onClick={() => update({ mode: value })}>
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>
            <h3>Tono IA</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tono IA">
              {INTENSITIES.map(({ value, label }) => (
                <button key={value} className="chip" type="button" disabled={busy} aria-pressed={draft.intensity === value} onClick={() => update({ intensity: value })}>{label}</button>
              ))}
            </div>
          </section>
          <label className="card privacy-toggle">
            <ShieldCheck size={20} />
            <span><strong>Modo privado</strong><small>{import.meta.env.DEV ? 'Omite esta consulta del historial.' : 'Las consultas de la versión pública no se guardan.'}</small></span>
            {import.meta.env.DEV && <input type="checkbox" checked={draft.ephemeral} disabled={busy} onChange={(event) => update({ ephemeral: event.target.checked })} />}
          </label>
          <button type="submit" className="action primary generate-button" disabled={!ready || busy || recording}><Sparkles size={19} /> {busy ? 'Generando respuestas…' : 'Generar respuestas'}</button>
          {busy && <SkeletonCards label="Generando respuestas" count={1} />}
        </div>
      </div>
    </form>
  )
}
