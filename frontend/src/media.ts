import { AUDIO_TYPES, IMAGE_TYPES } from './content'

export function validateFile(file: File, kind: 'screenshot' | 'audio') {
  const image = kind === 'screenshot'
  const allowed = (image ? IMAGE_TYPES : AUDIO_TYPES).split(',')
  const extension = file.name.match(/\.[^.]+$/)?.[0]?.toLowerCase()
  if (!extension || !allowed.includes(extension)) {
    return image ? 'Elige una captura PNG, JPG o WebP.' : 'Elige un audio OGG, MP3, WAV o M4A.'
  }
  if (file.size === 0) return 'El archivo está vacío.'
  const limit = image ? 10 : 25
  if (file.size > limit * 1024 * 1024) return `El archivo supera el límite de ${limit} MiB.`
  return ''
}

export async function encodeRecording(blob: Blob) {
  const sampleRate = 16000
  const decoder = new OfflineAudioContext(1, 1, sampleRate)
  const audio = await decoder.decodeAudioData(await blob.arrayBuffer())
  const channels = Array.from({ length: audio.numberOfChannels }, (_, index) => audio.getChannelData(index))
  const dataSize = audio.length * 2
  const output = new DataView(new ArrayBuffer(44 + dataSize))
  const writeTag = (offset: number, tag: string) => {
    for (let index = 0; index < tag.length; index += 1) output.setUint8(offset + index, tag.charCodeAt(index))
  }
  writeTag(0, 'RIFF')
  output.setUint32(4, 36 + dataSize, true)
  writeTag(8, 'WAVE')
  writeTag(12, 'fmt ')
  output.setUint32(16, 16, true)
  output.setUint16(20, 1, true)
  output.setUint16(22, 1, true)
  output.setUint32(24, sampleRate, true)
  output.setUint32(28, sampleRate * 2, true)
  output.setUint16(32, 2, true)
  output.setUint16(34, 16, true)
  writeTag(36, 'data')
  output.setUint32(40, dataSize, true)
  for (let index = 0; index < audio.length; index += 1) {
    const value = channels.reduce((sum, channel) => sum + (channel[index] ?? 0), 0) / channels.length
    const sample = Math.min(1, Math.max(-1, value))
    output.setInt16(44 + index * 2, sample < 0 ? sample * 32768 : sample * 32767, true)
  }
  return new File([output.buffer], 'nota-de-voz.wav', { type: 'audio/wav' })
}
