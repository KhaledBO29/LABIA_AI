import { Flame, Heart, Shield, Smile, Zap } from 'lucide-react'
import type { Draft, Intensity, Mode } from './services/api'

export const MODES = [
  { value: 'ligue', label: 'Ligue', badge: 'Coqueteo', icon: Heart },
  { value: 'reclamo', label: 'Reclamo', badge: 'Manejar queja', icon: Flame },
  { value: 'limite', label: 'Límites', badge: 'Poner límites', icon: Shield },
  { value: 'humor', label: 'Humor', badge: 'Humor', icon: Smile },
] as const

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'tranquilo', label: 'Chill' },
  { value: 'normal', label: 'Normal' },
  { value: 'directo', label: 'Directo' },
]

export const EMPTY_DRAFT: Draft = {
  mode: 'ligue', intensity: 'normal', text: '', ephemeral: false, screenshot: null, audio: null,
}

export const IMAGE_TYPES = '.png,.jpg,.jpeg,.webp'
export const AUDIO_TYPES = '.ogg,.mp3,.wav,.m4a,.webm'

export function modeDetails(mode: Mode) {
  return MODES.find((item) => item.value === mode) ?? MODES[0]
}

export const TEMPLATES = [
  {
    title: 'Límite amable pero firme', mode: 'limite', icon: Shield,
    text: 'Gracias por pensar en mí, pero en este momento necesito priorizar mi descanso.',
  },
  {
    title: 'Respuesta con humor', mode: 'ligue', icon: Heart,
    text: '¿Eso es una invitación formal o solo estás probando tu suerte hoy?',
  },
  {
    title: 'Abrir la conversación', mode: 'reclamo', icon: Zap,
    text: 'Esto me quedó dando vueltas. ¿Podemos hablarlo con calma?',
  },
] as const
