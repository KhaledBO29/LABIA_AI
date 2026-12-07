import { Check, Copy } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const [feedback, setFeedback] = useState('')
  const timer = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  async function copy() {
    window.clearTimeout(timer.current)
    try {
      if (!navigator.clipboard?.writeText) throw new Error()
      await navigator.clipboard.writeText(text)
      setFeedback('¡Copiado!')
    } catch {
      setFeedback('No se pudo copiar')
    }
    timer.current = window.setTimeout(() => setFeedback(''), 2400)
  }

  const Icon = feedback === '¡Copiado!' ? Check : Copy
  return <button type="button" className="action copy-button" onClick={() => void copy()}><Icon size={16} /><span aria-live="polite">{feedback || label}</span></button>
}
