import { useId, useState } from 'react'
import type { CardFilter } from '../domain/card-filters'
import { CARD_TYPE_LABELS, CARD_TYPES, type CardType } from '../domain/card'
import type { BoardLabel } from '../domain/label'
import type { Person } from '../domain/person'
import { SelectField, TextField } from '@/shared/ui'

interface BoardToolbarProps {
  filter: CardFilter
  onFilter: (patch: Partial<CardFilter>) => void
  people: readonly Person[]
  labels: readonly BoardLabel[]
  myId: string
  showLabelText: boolean
  onToggleLabelText: () => void
  onToggleSubtasks: () => void
}

/** Busca, filtros e preferências de exibição do quadro. */
export function BoardToolbar({
  filter,
  onFilter,
  people,
  labels,
  myId,
  showLabelText,
  onToggleLabelText,
  onToggleSubtasks,
}: BoardToolbarProps) {
  const mine = filter.assigneeId === myId
  // No celular os filtros ficam recolhidos atrás de um botão (do tablet em diante, sempre à vista).
  const [expanded, setExpanded] = useState(false)
  const moreId = useId()
  const active = [filter.assigneeId, filter.type, filter.labelId, filter.hideSubtasks].filter(Boolean).length
  return (
    <div
      className="bd-toolbar"
      role="search"
      aria-label="Filtros do quadro"
      data-expanded={expanded || undefined}
    >
      <TextField
        label="Buscar"
        type="search"
        placeholder="Buscar por título ou #número"
        value={filter.search}
        onChange={(event) => onFilter({ search: event.target.value })}
      />
      <button
        type="button"
        className="bd-chip bd-toolbar__toggle"
        aria-expanded={expanded}
        aria-controls={moreId}
        onClick={() => setExpanded(!expanded)}
      >
        Filtros{active > 0 && ` (${active})`}
      </button>
      <div id={moreId} className="bd-toolbar__more">
        <button
          type="button"
          className="bd-chip"
          aria-pressed={mine}
          onClick={() => onFilter({ assigneeId: mine ? '' : myId })}
        >
          Meus cards
        </button>
        <SelectField
          label="Responsável"
          value={filter.assigneeId}
          onChange={(event) => onFilter({ assigneeId: event.target.value })}
        >
          <option value="">Todos os responsáveis</option>
          {people.map((person) => (
            <option key={person.id} value={person.id}>
              {person.fullName ?? '—'}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Tipo"
          value={filter.type}
          onChange={(event) => onFilter({ type: event.target.value as CardType | '' })}
        >
          <option value="">Todos os tipos</option>
          {CARD_TYPES.map((type) => (
            <option key={type} value={type}>
              {CARD_TYPE_LABELS[type]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Rótulo"
          value={filter.labelId}
          onChange={(event) => onFilter({ labelId: event.target.value })}
        >
          <option value="">Todos os rótulos</option>
          {labels.map((label) => (
            <option key={label.id} value={label.id}>
              {label.name}
            </option>
          ))}
        </SelectField>
        <button type="button" className="bd-chip" aria-pressed={showLabelText} onClick={onToggleLabelText}>
          Texto dos rótulos
        </button>
        <button
          type="button"
          className="bd-chip"
          aria-pressed={filter.hideSubtasks}
          onClick={onToggleSubtasks}
        >
          Sem subtarefas
        </button>
      </div>
    </div>
  )
}
