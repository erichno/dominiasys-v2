import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CardTile, type CardDisplay } from './CardTile'
import type { Card } from '../domain/card'
import type { BoardColumn } from '../domain/column'
import { Button } from '@/shared/ui'

interface ColumnViewProps {
  column: BoardColumn
  cards: readonly Card[]
  display: CardDisplay
  canEdit: boolean
  onOpenCard: (id: string) => void
  onAddCard: (title: string) => Promise<boolean>
  onRename: (title: string) => void
  onToggleDone: () => void
  onDelete: () => void
}

function AddCard({ onAdd }: { onAdd: (title: string) => Promise<boolean> }) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return // Enter repetido durante a ida ao servidor não cria um segundo card
    if (title.trim() === '') return setAdding(false)
    setBusy(true)
    const added = await onAdd(title)
    setBusy(false)
    if (added) {
      setTitle('')
      setAdding(false)
    }
  }

  if (!adding) {
    return (
      <Button variant="ghost" size="sm" className="bd-column__add" onClick={() => setAdding(true)}>
        + Adicionar card
      </Button>
    )
  }
  return (
    <div className="bd-column__form">
      <textarea
        className="ds-input ds-textarea"
        aria-label="Título do card"
        autoFocus
        rows={2}
        maxLength={200}
        value={title}
        placeholder="Título do card"
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault()
            void submit()
          }
          if (event.key === 'Escape') setAdding(false)
        }}
      />
      <div className="bd-actions">
        <Button size="sm" onClick={() => void submit()} loading={busy}>
          Adicionar
        </Button>
        <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
          Cancelar
        </Button>
      </div>
    </div>
  )
}

export function ColumnView({
  column,
  cards,
  display,
  canEdit,
  onOpenCard,
  onAddCard,
  onRename,
  onToggleDone,
  onDelete,
}: ColumnViewProps) {
  const { setNodeRef, isOver } = useDroppable({ id: column.id, data: { type: 'column' } })
  const [renaming, setRenaming] = useState(false)

  function finishRename(value: string) {
    setRenaming(false)
    if (value.trim() !== '' && value.trim() !== column.title) onRename(value)
  }

  return (
    <section className="bd-column" aria-label={`Coluna ${column.title}`}>
      <header className="bd-column__head" style={{ '--column-color': column.color } as React.CSSProperties}>
        {renaming ? (
          <input
            className="ds-input bd-column__rename"
            aria-label="Nome da coluna"
            autoFocus
            maxLength={60}
            defaultValue={column.title}
            onBlur={(event) => finishRename(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') finishRename(event.currentTarget.value)
              if (event.key === 'Escape') setRenaming(false)
            }}
          />
        ) : canEdit ? (
          <button
            type="button"
            className="bd-column__title"
            onClick={() => setRenaming(true)}
            title="Renomear"
          >
            {column.title}
          </button>
        ) : (
          <h2 className="bd-column__title">{column.title}</h2>
        )}
        <span className="bd-column__count" aria-label={`${cards.length} cards`}>
          {cards.length}
        </span>
        {column.isDone && (
          <span className="bd-column__done" title="Cards desta coluna contam como concluídos">
            ✓
          </span>
        )}
        {canEdit && (
          <details className="bd-menu">
            <summary aria-label={`Opções da coluna ${column.title}`}>⋯</summary>
            <div className="bd-menu__panel">
              <button type="button" onClick={onToggleDone}>
                {column.isDone ? 'Não contar como concluída' : 'Contar como concluída'}
              </button>
              <button type="button" className="is-danger" onClick={onDelete}>
                Excluir coluna
              </button>
            </div>
          </details>
        )}
      </header>

      <div ref={setNodeRef} className={`bd-column__body${isOver ? ' is-over' : ''}`}>
        <SortableContext items={cards.map((card) => card.id)} strategy={verticalListSortingStrategy}>
          {cards.map((card) => (
            <CardTile
              key={card.id}
              card={card}
              display={display}
              canDrag={canEdit}
              onOpen={() => onOpenCard(card.id)}
            />
          ))}
        </SortableContext>
        {cards.length === 0 && (
          <p className="bd-column__empty">{canEdit ? 'Arraste um card para cá' : 'Sem cards'}</p>
        )}
      </div>

      {canEdit && <AddCard onAdd={onAddCard} />}
    </section>
  )
}
