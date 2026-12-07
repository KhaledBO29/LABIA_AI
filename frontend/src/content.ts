import { Flame, Heart, Shield, Smile, Zap } from 'lucide-react'
import type { Draft, Intensity, Mode, PreferredTone, RelationshipIntent } from './services/api'

export const MODES = [
  { value: 'ligue', label: 'Ligue', badge: 'Coqueteo', icon: Heart },
  { value: 'reclamo', label: 'Reclamo', badge: 'Manejar queja', icon: Flame },
  { value: 'limite', label: 'Límites', badge: 'Poner límites', icon: Shield },
  { value: 'humor', label: 'Humor', badge: 'Humor', icon: Smile },
] as const

export const INTENSITIES: { value: Intensity; label: string }[] = [
  { value: 'casual', label: 'Casual' },
  { value: 'sutil', label: 'Sutil' },
  { value: 'jugueton', label: 'Juguetón' },
  { value: 'coqueto', label: 'Coqueto' },
  { value: 'atrevido', label: 'Atrevido' },
]

export const RELATIONSHIP_INTENTS: { value: RelationshipIntent; label: string }[] = [
  { value: 'divertirse', label: 'Pasar el rato y divertirme' },
  { value: 'conocer', label: 'Conocerle y ver qué sucede' },
  { value: 'seria', label: 'Una relación seria' },
  { value: 'cita', label: 'Proponer una cita' },
  { value: 'casual_adultos', label: 'Algo casual (adultos)' },
  { value: 'amistad_derechos_adultos', label: 'Amistad con derechos (adultos)' },
  { value: 'amistad', label: 'Solamente amistad' },
  { value: 'recuperar_conexion', label: 'Recuperar la conexión' },
  { value: 'resolver_malentendido', label: 'Resolver un malentendido' },
  { value: 'no_se', label: 'Todavía no lo tengo claro' },
  { value: 'otro', label: 'Otro objetivo' },
]

export const PREFERRED_TONES: { value: PreferredTone; label: string }[] = [
  { value: 'automatico', label: 'Automático' },
  { value: 'natural', label: 'Natural' },
  { value: 'divertido', label: 'Divertido' },
  { value: 'coqueto', label: 'Coqueto' },
  { value: 'romantico', label: 'Romántico' },
  { value: 'misterioso', label: 'Misterioso' },
  { value: 'directo', label: 'Directo' },
  { value: 'seguro', label: 'Seguro' },
  { value: 'atrevido', label: 'Atrevido' },
  { value: 'casual', label: 'Casual' },
  { value: 'empatico', label: 'Empático' },
  { value: 'serio', label: 'Serio' },
]

export const EMPTY_DRAFT: Draft = {
  mode: 'ligue', intensity: 'jugueton', relationshipIntent: 'no_se', customIntent: '',
  preferredTone: 'automatico', relationshipStage: 'desconocida', ageStatus: 'desconocida',
  text: '', ephemeral: false, screenshots: [], audio: null,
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
