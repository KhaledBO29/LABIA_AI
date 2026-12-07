import { History as HistoryIcon, Search } from 'lucide-react'
import { useState } from 'react'
import { modeDetails, TEMPLATES } from '../content'
import { CopyButton } from '../components/CopyButton'
import { HistoryCard } from '../components/HistoryCards'
import { SkeletonCards } from '../components/SkeletonCards'
import type { HistoryEntry } from '../services/api'

type Filter = 'Recientes' | 'Guardados' | 'Plantillas'
const FILTERS: Filter[] = ['Recientes', 'Guardados', 'Plantillas']

function searchable(text: string) {
  return text.toLocaleLowerCase('es').normalize('NFD').replace(/\p{Diacritic}/gu, '')
}

export function HistoryView({ entries, busy, error, open, remove, deleting, saved, toggleSaved, more }: {
  entries: HistoryEntry[]
  busy: boolean
  error: string
  open: (entry: HistoryEntry) => void
  remove: (id: string) => void
  deleting: string | null
  saved: string[]
  toggleSaved: (id: string) => void
  more?: () => void
}) {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState<Filter>('Recientes')
  const search = searchable(query.trim())
  const filtered = entries.filter((entry) =>
    (filter !== 'Guardados' || saved.includes(entry.id)) &&
    (!search || [modeDetails(entry.mode).badge, entry.text, ...entry.result.replies.map((reply) => reply.suggested_message)]
      .some((value) => value && searchable(value).includes(search))),
  )
  const templates = TEMPLATES.filter(({ title, text, mode }) =>
    !search || searchable(`${title} ${text} ${modeDetails(mode).badge}`).includes(search),
  )

  return (
    <div className="stack history-page">
      <header>
        <h1>Historial y Plantillas</h1>
        <p className="muted">Tus conversaciones recientes, respuestas guardadas y tonos listos para usar.</p>
      </header>
      <label className="search-field">
        <Search size={21} />
        <input type="search" aria-label="Buscar conversaciones o plantillas" placeholder="Buscar conversaciones o plantillas…" value={query} onChange={(event) => setQuery(event.target.value)} />
      </label>
      <div className="filter-list" role="group" aria-label="Filtrar historial">
        {FILTERS.map((tab) => <button key={tab} className="chip" type="button" aria-pressed={filter === tab} onClick={() => setFilter(tab)}>{tab}</button>)}
      </div>
      {filter !== 'Plantillas' && (
        <section className="stack history-section">
          <div className="section-heading"><h2>Conversaciones y respuestas</h2><span className="muted text-sm">{filtered.length} {filtered.length === 1 ? 'elemento' : 'elementos'}</span></div>
          {error && <p className="alert" role="alert">{error}</p>}
          {busy && <SkeletonCards label="Cargando historial" />}
          {!busy && !error && !filtered.length && (
            <div className="card empty-recent">
              <HistoryIcon size={20} /><p className="muted">{search ? 'No encontramos coincidencias.' : filter === 'Guardados' ? 'Aún no has guardado favoritos.' : 'Todavía no hay conversaciones guardadas.'}</p>
            </div>
          )}
          <div className="history-grid">
            {filtered.map((entry) => <HistoryCard key={entry.id} entry={entry} open={open} remove={remove} deleting={entry.id === deleting} saved={saved.includes(entry.id)} toggleSaved={toggleSaved} />)}
          </div>
          {more && <button type="button" className="action" disabled={busy} onClick={more}>Cargar más</button>}
        </section>
      )}
      {filter !== 'Guardados' && (
        <section className="stack template-section">
          <div className="section-heading"><h2>Plantillas reutilizables</h2><span className="template-note">Acceso rápido</span></div>
          {templates.length === 0 && <p className="muted">No encontramos plantillas con esa búsqueda.</p>}
          <div className="template-grid">
            {templates.map(({ title, text, mode, icon: Icon }) => (
              <article className="card template-card" key={title}>
                <div className={`template-category text-${mode}`}><span>{modeDetails(mode).badge}</span><Icon size={19} /></div>
                <h3>{title}</h3>
                <p className="muted">«{text}»</p>
                <CopyButton text={text} label="Usar plantilla" />
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
