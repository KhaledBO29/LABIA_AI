import { Mic, Paperclip, Square, X } from 'lucide-react'
import { useRef } from 'react'
import { AUDIO_TYPES } from '../content'
import { useObjectUrl } from '../hooks/useObjectUrl'
import { MAX_RECORDING_SECONDS, useRecorder } from '../hooks/useRecorder'

const BARS = [0.2, 0.38, 0.62, 0.48, 0.76, 0.94, 0.56, 1, 0.74, 0.49, 0.84, 0.6, 0.36, 0.2]

function timecode(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

export function VoiceInput({ file, attach, clear, onError, busy, setRecording }: {
  file: File | null
  attach: (file: File) => void
  clear: () => void
  onError: (message: string) => void
  busy: boolean
  setRecording: (active: boolean) => void
}) {
  const source = useObjectUrl(file)
  const picker = useRef<HTMLInputElement>(null)
  const recorder = useRecorder(
    (audio) => { attach(audio); setRecording(false) },
    (message) => { onError(message); if (message) setRecording(false) },
  )
  const recording = recorder.state === 'recording'
  const pending = recorder.state === 'requesting' || recorder.state === 'processing'
  return (
    <section className="card voice-card">
      <div className="section-heading"><h2>Nota de voz</h2><Mic size={19} className="muted" /></div>
      <div className={`voice-stage ${recording ? 'is-recording' : ''}`}>
        <div className="waveform" ref={recorder.meter} aria-hidden="true">
          {BARS.map((height, index) => <span key={index} style={{ height: `${height * 100}%` }} />)}
        </div>
        <button
          type="button" className="mic-button" disabled={busy || pending}
          aria-label={recording ? 'Detener grabación' : 'Grabar nota de voz'}
          onClick={() => {
            if (recording) recorder.stop()
            else { setRecording(true); void recorder.start() }
          }}
        >
          {recording ? <Square size={22} fill="currentColor" /> : <Mic size={25} />}
        </button>
        <p className="muted" role="status">
          {recording ? `Grabando · ${timecode(recorder.seconds)} / ${timecode(MAX_RECORDING_SECONDS)}`
            : pending ? (recorder.state === 'requesting' ? 'Esperando permiso del micrófono…' : 'Preparando la nota de voz…')
            : 'Toca para grabar'}
        </p>
      </div>
      {source && (
        <div className="audio-preview">
          <audio src={source} controls aria-label="Reproducir nota de voz" />
          <button type="button" className="icon-button" onClick={clear} aria-label="Quitar audio" disabled={busy || recording || pending}><X size={18} /></button>
        </div>
      )}
      <button type="button" className="action attachment-button" disabled={busy || recording || pending} onClick={() => picker.current?.click()}>
        <Paperclip size={16} /> {file ? 'Cambiar archivo de audio' : 'Adjuntar archivo'}
      </button>
      <input ref={picker} type="file" accept={AUDIO_TYPES} hidden disabled={busy || recording || pending}
        onChange={(event) => { const selected = event.currentTarget.files?.[0]; if (selected) attach(selected); event.currentTarget.value = '' }} />
    </section>
  )
}
