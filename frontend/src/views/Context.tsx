import { ArrowLeft, ImageIcon, Mic, Paperclip, ShieldCheck, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AUDIO_TYPES, INTENSITIES, MODES } from '../content'
import type { Draft } from '../services/api'

interface Props {
  draft: Draft
  update: (update: Partial<Draft>) => void
  busy: boolean
  generate: () => void
}

export function Context({ draft, update, busy, generate }: Props) {
  const ready = Boolean(draft.screenshot || draft.audio || draft.text.trim())
  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); generate() }}>
      <Link className="back-link" to="/"><ArrowLeft size={17} /> Inicio</Link>
      <header>
        <h1>Contexto del chat</h1>
        <p className="muted">Añade lo que pasó y elige cómo quieres responder.</p>
      </header>
      <div className="context-grid">
        <div className="stack">
          <section className="card capture-strip">
            <ImageIcon size={23} />
            <div><h2>Captura del chat</h2><p className="muted">{draft.screenshot?.name || 'Sin captura adjunta'}</p></div>
            <Link className="text-link" to="/">{draft.screenshot ? 'Cambiar' : 'Añadir'}</Link>
          </section>
          <section className="card voice-card">
            <div className="section-heading"><h2>Nota de voz</h2><Mic size={20} /></div>
            <label htmlFor="audio-upload" className="action"><Paperclip size={16} /> {draft.audio ? 'Cambiar audio' : 'Adjuntar audio'}</label>
            <input id="audio-upload" type="file" accept={AUDIO_TYPES} className="sr-only" disabled={busy}
              onChange={(event) => { const file = event.currentTarget.files?.[0]; if (file) update({ audio: file }); event.currentTarget.value = '' }} />
            {draft.audio && <p className="muted">{draft.audio.name}</p>}
          </section>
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
            <span><strong>Modo privado</strong><small>Omite esta consulta del historial.</small></span>
            <input type="checkbox" checked={draft.ephemeral} disabled={busy} onChange={(event) => update({ ephemeral: event.target.checked })} />
          </label>
          <button type="submit" className="action primary generate-button" disabled={!ready || busy}><Sparkles size={19} /> {busy ? 'Generando respuestas…' : 'Generar respuestas ✨'}</button>
        </div>
      </div>
    </form>
  )
}
