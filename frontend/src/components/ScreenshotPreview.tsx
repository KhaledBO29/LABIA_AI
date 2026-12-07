import { ArrowDown, ArrowUp, X } from 'lucide-react'
import { useObjectUrl } from '../hooks/useObjectUrl'

export function ScreenshotPreview({ file, index, total, remove, move }: {
  file: File
  index: number
  total: number
  remove: () => void
  move: (from: number, to: number) => void
}) {
  const preview = useObjectUrl(file)
  return (
    <article className="card screenshot-item">
      {preview && <img className="capture-thumb" src={preview} alt={`Vista previa de la captura ${index + 1}`} />}
      <span className="screenshot-name">{index + 1}. {file.name}</span>
      <button type="button" className="icon-button" aria-label="Mover captura arriba" disabled={index === 0} onClick={() => move(index, index - 1)}><ArrowUp size={17} /></button>
      <button type="button" className="icon-button" aria-label="Mover captura abajo" disabled={index === total - 1} onClick={() => move(index, index + 1)}><ArrowDown size={17} /></button>
      <button type="button" className="icon-button danger" aria-label="Quitar captura" onClick={remove}><X size={17} /></button>
    </article>
  )
}
