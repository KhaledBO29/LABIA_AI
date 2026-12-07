import { ArrowLeft, ImageIcon, ShieldCheck, Sparkles } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { INTENSITIES, MODES, PREFERRED_TONES, RELATIONSHIP_INTENTS } from '../content'
import { VoiceInput } from '../components/VoiceInput'
import { SkeletonCards } from '../components/SkeletonCards'
import { ScreenshotPreview } from '../components/ScreenshotPreview'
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
  const [recording, setRecording] = useState(false)
  const ready = Boolean(draft.screenshots.length || draft.audio || draft.text.trim())
  const hasIntent = draft.relationshipIntent !== 'otro' || Boolean(draft.customIntent.trim())

  function attachAudio(audio: File) {
    const error = validateFile(audio, 'audio')
    onError(error)
    if (!error) update({ audio })
  }

  function addScreenshots(files: FileList | File[]) {
    const incoming = [...files]
    const issue = incoming.map((file) => validateFile(file, 'screenshot')).find(Boolean) ?? ''
    if (issue) { onError(issue); return }
    const unique = incoming.filter((file) => !draft.screenshots.some((existing) => existing.name === file.name && existing.size === file.size))
    if (draft.screenshots.length + unique.length > 5) { onError('Puedes adjuntar hasta cinco capturas.'); return }
    onError('')
    update({ screenshots: [...draft.screenshots, ...unique] })
  }

  function moveScreenshot(from: number, to: number) {
    if (to < 0 || to >= draft.screenshots.length) return
    const screenshots = [...draft.screenshots]
    const [file] = screenshots.splice(from, 1)
    if (!file) return
    screenshots.splice(to, 0, file)
    update({ screenshots })
  }

  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); if (ready && hasIntent && !recording && !busy) generate() }}>
      <Link className="back-link" to="/"><ArrowLeft size={17} /> Inicio</Link>
      <header>
        <h1>Contexto del chat</h1>
        <p className="muted">Añade lo que pasó y elige cómo quieres responder.</p>
      </header>
      <div className="context-grid">
        <div className="stack">
          <section className="card stack screenshot-manager">
            <div className="section-heading">
              <div><h2>Capturas del chat</h2><p className="muted">Agrega hasta cinco im&aacute;genes en orden, de la m&aacute;s antigua a la m&aacute;s reciente.</p></div>
              <label className="action attachment-button">
                {draft.screenshots.length ? 'Agregar' : 'Elegir'}
                <input hidden type="file" accept=".png,.jpg,.jpeg,.webp" multiple disabled={busy} onChange={(event) => { if (event.currentTarget.files?.length) addScreenshots(event.currentTarget.files); event.currentTarget.value = '' }} />
              </label>
            </div>
            {draft.screenshots.length === 0
              ? <div className="capture-empty"><ImageIcon size={23} /><span className="muted">Sin capturas adjuntas</span></div>
              : <div className="screenshot-list">{draft.screenshots.map((file, index) => <ScreenshotPreview key={`${file.name}-${file.size}-${file.lastModified}`} file={file} index={index} total={draft.screenshots.length} move={moveScreenshot} remove={() => update({ screenshots: draft.screenshots.filter((_, current) => current !== index) })} />)}</div>}
            <p className="muted">Las capturas y audios pueden incluir datos personales. Adjunta solo contenido que tengas permiso de analizar.</p>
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
            <h3>Intensidad</h3>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Tono IA">
              {INTENSITIES.map(({ value, label }) => (
                <button key={value} className="chip" type="button" disabled={busy} aria-pressed={draft.intensity === value} onClick={() => update({ intensity: value })}>{label}</button>
              ))}
            </div>
            <label className="stack">
              <strong>¿Qué buscas con esta persona?</strong>
              <select className="field" value={draft.relationshipIntent} disabled={busy} onChange={(event) => update({ relationshipIntent: event.target.value as Draft['relationshipIntent'] })}>
                {RELATIONSHIP_INTENTS.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            {draft.relationshipIntent === 'otro' && <label className="stack"><strong>Cuéntanos tu objetivo</strong><input className="field" maxLength={200} value={draft.customIntent} disabled={busy} onChange={(event) => update({ customIntent: event.target.value })} placeholder="Por ejemplo: retomar una amistad" /></label>}
            <label className="stack">
              <strong>Tono de la respuesta</strong>
              <select className="field" value={draft.preferredTone} disabled={busy} onChange={(event) => update({ preferredTone: event.target.value as Draft['preferredTone'] })}>
                {PREFERRED_TONES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="stack">
              <strong>Etapa de la relación</strong>
              <select className="field" value={draft.relationshipStage} disabled={busy} onChange={(event) => update({ relationshipStage: event.target.value as Draft['relationshipStage'] })}>
                <option value="desconocida">No lo tengo claro</option><option value="conociendose">Apenas nos conocemos</option><option value="amistad">Somos amigos</option><option value="saliendo">Estamos saliendo</option><option value="relacion">Tenemos una relación</option>
              </select>
            </label>
            <label className="stack">
              <strong>Edad de ambas personas</strong>
              <select className="field" value={draft.ageStatus} disabled={busy} onChange={(event) => update({ ageStatus: event.target.value as Draft['ageStatus'] })}>
                <option value="desconocida">No está confirmada</option><option value="ambos_adultos">Ambas personas somos adultas</option>
              </select>
              <small className="muted">Si no se confirma, la IA evitará sugerencias sexuales.</small>
            </label>
          </section>
          <label className="card privacy-toggle">
            <ShieldCheck size={20} />
            <span><strong>Modo privado</strong><small>{import.meta.env.DEV ? 'Omite esta consulta del historial.' : 'Las consultas de la versión pública no se guardan.'}</small></span>
            {import.meta.env.DEV && <input type="checkbox" checked={draft.ephemeral} disabled={busy} onChange={(event) => update({ ephemeral: event.target.checked })} />}
          </label>
          <button type="submit" className="action primary generate-button" disabled={!ready || !hasIntent || busy || recording}><Sparkles size={19} /> {busy ? 'Generando respuestas…' : 'Generar respuestas'}</button>
          {busy && <SkeletonCards label="Generando respuestas" count={1} />}
        </div>
      </div>
    </form>
  )
}
