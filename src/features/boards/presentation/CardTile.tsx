import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CARD_TYPE_LABELS, formatIsoDate, isOverdue, PRIORITY_LABELS, type Card } from '../domain/card'
import type { BoardLabel } from '../domain/label'
import { initials, type Person } from '../domain/person'

/** O que o card precisa para se desenhar, vindo do quadro. */
export interface CardDisplay {
  readonly labels: readonly BoardLabel[]
  readonly cardLabels: Readonly<Record<string, readonly string[]>>
  readonly cardAssignees: Readonly<Record<string, readonly string[]>>
  readonly cardAttachments: Readonly<Record<string, number>>
  readonly people: readonly Person[]
  readonly childCounts: Readonly<Record<string, number>>
  readonly showLabelText: boolean
  /** Hoje (AAAA-MM-DD), para marcar atrasados. */
  readonly today: string
}

export function CardFace({ card, display }: { card: Card; display: CardDisplay }) {
  const labels = display.labels.filter((label) => display.cardLabels[card.id]?.includes(label.id))
  const assignees = (display.cardAssignees[card.id] ?? []).flatMap(
    (id) => display.people.find((p) => p.id === id) ?? [],
  )
  const children = display.childCounts[card.id]
  const attachments = display.cardAttachments[card.id] ?? 0

  return (
    <>
      {labels.length > 0 && (
        <span className="bd-card__labels">
          {labels.map((label) => (
            <span
              key={label.id}
              className={display.showLabelText ? 'bd-card__label bd-card__label--text' : 'bd-card__label'}
              style={{ background: label.color }}
              title={label.name}
            >
              {display.showLabelText ? label.name : <span className="sr-only">{label.name}</span>}
            </span>
          ))}
        </span>
      )}
      <span className="bd-card__title">{card.title}</span>
      <span className="bd-card__meta">
        <span className="bd-card__number">#{card.number}</span>
        {card.type !== 'tarefa' && <span className="bd-card__tag">{CARD_TYPE_LABELS[card.type]}</span>}
        {card.priority !== 'medium' && (
          <span className={`bd-card__tag bd-card__tag--${card.priority}`}>
            {PRIORITY_LABELS[card.priority]}
          </span>
        )}
        {!!children && (
          <span className="bd-card__tag">{children === 1 ? '1 card filho' : `${children} cards filhos`}</span>
        )}
        {attachments > 0 && (
          <span className="bd-card__clip" title={attachments === 1 ? '1 anexo' : `${attachments} anexos`}>
            <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" focusable="false">
              <path d="M21.4 11.1 12.3 20.2a6 6 0 0 1-8.5-8.5l9.2-9.2a4 4 0 0 1 5.7 5.7l-9.2 9.2a2 2 0 0 1-2.8-2.8l8.5-8.5" />
            </svg>
            {attachments}
            <span className="sr-only">{attachments === 1 ? ' anexo' : ' anexos'}</span>
          </span>
        )}
        {card.dueDate && (
          <span className={isOverdue(card, display.today) ? 'bd-card__due is-overdue' : 'bd-card__due'}>
            {isOverdue(card, display.today) ? 'Atrasado · ' : ''}
            {formatIsoDate(card.dueDate, true)}
          </span>
        )}
        {assignees.length > 0 && (
          <span
            className="bd-card__avatars"
            title={assignees.map((person) => person.fullName ?? '—').join(', ')}
          >
            {assignees.slice(0, 3).map((person) => (
              <span key={person.id} className="bd-avatar" aria-hidden="true">
                {initials(person.fullName)}
              </span>
            ))}
            {assignees.length > 3 && (
              <span className="bd-avatar bd-avatar--more">+{assignees.length - 3}</span>
            )}
            <span className="sr-only">
              Responsáveis: {assignees.map((person) => person.fullName ?? '—').join(', ')}
            </span>
          </span>
        )}
      </span>
    </>
  )
}

const tileClass = (card: Card, extra = '') => `bd-card${extra}${card.parentId ? ' bd-card--child' : ''}`

function SortableTile({ card, display, onOpen }: { card: Card; display: CardDisplay; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: card.id,
    data: { type: 'card' },
  })
  return (
    <button
      type="button"
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={tileClass(card, isDragging ? ' is-dragging' : '')}
      onClick={onOpen}
      {...attributes}
      {...listeners}
    >
      <CardFace card={card} display={display} />
    </button>
  )
}

/**
 * Card do quadro. Quem pode editar arrasta; quem só vê recebe um botão comum — um card "arrastável
 * desabilitado" seria anunciado como desabilitado por leitores de tela, embora abra normalmente.
 */
export function CardTile({
  card,
  display,
  canDrag,
  onOpen,
}: {
  card: Card
  display: CardDisplay
  canDrag: boolean
  onOpen: () => void
}) {
  if (canDrag) return <SortableTile card={card} display={display} onOpen={onOpen} />
  return (
    <button type="button" className={`${tileClass(card)} bd-card--static`} onClick={onOpen}>
      <CardFace card={card} display={display} />
    </button>
  )
}
