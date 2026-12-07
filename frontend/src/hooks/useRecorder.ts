import { useEffect, useRef, useState } from 'react'
import { encodeRecording } from '../media'

export const MAX_RECORDING_SECONDS = 120
type RecordingState = 'idle' | 'requesting' | 'recording' | 'processing'

function originalRecording(blob: Blob) {
  const mimeType = (blob.type.split(';', 1)[0] ?? '').toLowerCase()
  const extension = mimeType === 'audio/webm' ? 'webm'
    : mimeType === 'audio/ogg' ? 'ogg'
      : mimeType === 'audio/mp4' ? 'm4a' : ''
  if (!extension || !blob.size) throw new Error('Formato de grabación no compatible.')
  return new File([blob], `nota-de-voz.${extension}`, { type: mimeType })
}

interface Capture {
  stream?: MediaStream
  recorder?: MediaRecorder
  context?: AudioContext
  frame?: number
  clock?: number
  limit?: number
}

function release(capture: Capture) {
  if (capture.frame !== undefined) cancelAnimationFrame(capture.frame)
  window.clearInterval(capture.clock)
  window.clearTimeout(capture.limit)
  capture.stream?.getTracks().forEach((track) => track.stop())
  if (capture.context && capture.context.state !== 'closed') void capture.context.close().catch(() => undefined)
}

export function useRecorder(onFile: (file: File) => void, onError: (message: string) => void) {
  const [state, setState] = useState<RecordingState>('idle')
  const [seconds, setSeconds] = useState(0)
  const meter = useRef<HTMLDivElement>(null)
  const current = useRef<Capture | null>(null)

  useEffect(() => () => {
    const capture = current.current
    current.current = null
    if (!capture) return
    if (capture.recorder?.state === 'recording') capture.recorder.stop()
    release(capture)
  }, [])

  function reset(capture: Capture) {
    if (current.current !== capture) return
    current.current = null
    release(capture)
    setState('idle')
  }

  function stop() {
    const recorder = current.current?.recorder
    if (recorder?.state === 'recording') recorder.stop()
  }

  function startMeter(capture: Capture, stream: MediaStream) {
    if (!window.AudioContext) return
    try {
      const context = new AudioContext()
      capture.context = context
      const analyser = context.createAnalyser()
      analyser.fftSize = 256
      context.createMediaStreamSource(stream).connect(analyser)
      void context.resume().catch(() => undefined)
      const samples = new Uint8Array(analyser.fftSize)
      function render() {
        if (current.current !== capture) return
        analyser.getByteTimeDomainData(samples)
        let power = 0
        for (const sample of samples) power += (((sample ?? 128) - 128) / 128) ** 2
        const level = Math.min(1, Math.sqrt(power / samples.length) * 5)
        meter.current?.style.setProperty('--voice-level', String(level))
        capture.frame = requestAnimationFrame(render)
      }
      render()
    } catch {
      // La grabación sigue disponible aunque el medidor no pueda iniciarse.
    }
  }

  async function start() {
    if (current.current) return
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onError('La grabación necesita un navegador compatible en HTTPS o localhost. Puedes adjuntar un audio.')
      return
    }
    const capture: Capture = {}
    current.current = capture
    setState('requesting')
    setSeconds(0)
    onError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 } })
      capture.stream = stream
      if (current.current !== capture) {
        release(capture)
        return
      }

      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4']
        .find((type) => MediaRecorder.isTypeSupported(type))
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined)
      capture.recorder = recorder
      const chunks: Blob[] = []
      recorder.ondataavailable = ({ data }) => { if (data.size) chunks.push(data) }
      recorder.onerror = () => {
        if (current.current !== capture) return
        onError('La grabación se interrumpió. Intenta de nuevo o adjunta un audio.')
        reset(capture)
      }
      recorder.onstop = async () => {
        if (current.current !== capture) return
        release(capture)
        setState('processing')
        try {
          const recording = new Blob(chunks, { type: recorder.mimeType })
          let file: File
          try {
            file = await encodeRecording(recording)
          } catch {
            file = originalRecording(recording)
          }
          if (current.current === capture) onFile(file)
        } catch {
          if (current.current === capture) onError('No pudimos preparar el audio. Graba otra vez o adjunta un archivo.')
        } finally {
          reset(capture)
        }
      }

      recorder.start()
      setState('recording')
      const started = Date.now()
      capture.clock = window.setInterval(() => setSeconds(Math.min(MAX_RECORDING_SECONDS, Math.floor((Date.now() - started) / 1000))), 250)
      capture.limit = window.setTimeout(stop, MAX_RECORDING_SECONDS * 1000)
      startMeter(capture, stream)
    } catch (error) {
      if (current.current !== capture) return
      onError(error instanceof DOMException && error.name === 'NotAllowedError'
        ? 'El micrófono necesita permiso. Puedes adjuntar un audio o escribir el contexto.'
        : 'No se pudo iniciar el micrófono. Puedes adjuntar un audio o escribir el contexto.')
      reset(capture)
    }
  }

  return { state, seconds, meter, start, stop }
}
