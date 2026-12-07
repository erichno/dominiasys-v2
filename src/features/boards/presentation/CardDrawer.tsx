import { useEffect, useState } from 'react'
import { ActivityTab } from './ActivityTab'
import { AssigneePicker } from './AssigneePicker'
import { AttachmentsSection } from './AttachmentsSection'
import { ChecklistSection } from './ChecklistSection'
import { CommentsTab } from './CommentsTab'
import { LabelPicker } from './LabelPicker'
import { StorySection } from './StorySection'
import type { BoardScreenActions } from './use-board-screen'
import type { BoardData } from '../domain/board-data'
import {
  CARD_TYPE_LABELS,
  CARD_TYPES,
  PRIORITIES,
  PRIORITY_LABELS,
  type Card,
  type CardChanges,
  type CardPriority,
  type CardType,
} from '../domain/card'
import { planMove } from '../domain/drag'
import type { Person } from '../domain/person'
import { Alert, Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

type Tab = 'details' | 'comments' | 'activity'
const TABS: readonly { id: Tab; label: string }[] = [
  { id: 'details', label: 'Detalhes' },
  { id: 'comments', label: 'Comentários' },
  { id: 'activity', label: 'Histórico' },
]

interface CardDrawerProps {
  card: Card
  data: BoardData
  people: readonly Person[]
  canEdit: boolean
  actions: BoardScreenActions
  onOpenCard: (id: string) => void
  onClose: () => void
}

/** Detalhe do card, em painel lateral. Fecha com Esc. Com acesso só de leitura os campos ficam desabilitados. */
export function CardDrawer({ card, data, people, canEdit, actions, onOpenCard, onClose }: CardDrawerProps) {
  const [tab, setTab] = useState<Tab>('details')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  async function save(changes: CardChanges) {
    setError(null)
    const result = await actions.changeCard(card, changes)
    if (!result.ok) setError(result.error.message)
  }

  function moveToColumn(columnId: string) {
    const plan = planMove(data.cards, card.id, { kind: 'column', columnId })
    if (plan) void actions.moveCard(plan)
  }

  async function addChild(title: string) {
    const result = await actions.addCard(card.columnId, title, 'tarefa', card.id)
    return result.ok ? { ok: true } : { ok: false, message: result.error.message }
  }

  async function remove() {
    if (!window.confirm(`Excluir o card #${card.number}? Isso não pode ser desfeito.`)) return
    const result = await actions.removeCard(card.id)
    if (result.ok) onClose()
    else setError(result.error.message)
  }

  return (
    <div
      className="bd-drawer-backdrop"
      onMouseDown={(event) => event.target === event.currentTarget && onClose()}
    >
      <aside className="bd-drawer" role="dialog" aria-modal="true" aria-label={`Card #${card.number}`}>
        <header className="bd-drawer__head">
          <span className="bd-card__number">#{card.number}</span>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Fechar">
            ✕
          </Button>
        </header>

        <TextField
          key={`${card.id}:${card.title}`}
          label="Título"
          defaultValue={card.title}
          maxLength={200}
          disabled={!canEdit}
          onBlur={(event) => event.target.value !== card.title && void save({ title: event.target.value })}
        />

        <div className="bd-tabs" role="tablist" aria-label="Seções do card">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {error && <Alert tone="danger">{error}</Alert>}

        {tab === 'details' && (
          <div className="bd-drawer__body" role="tabpanel">
            <div className="bd-grid-2">
              <SelectField
                label="Coluna"
                value={card.columnId}
                disabled={!canEdit}
                onChange={(event) => moveToColumn(event.target.value)}
              >
                {data.columns.map((column) => (
                  <option key={column.id} value={column.id}>
                    {column.title}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Tipo"
                value={card.type}
                disabled={!canEdit}
                onChange={(event) => void save({ type: event.target.value as CardType })}
              >
                {CARD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {CARD_TYPE_LABELS[type]}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Prioridade"
                value={card.priority}
                disabled={!canEdit}
                onChange={(event) => void save({ priority: event.target.value as CardPriority })}
              >
                {PRIORITIES.map((priority) => (
                  <option key={priority} value={priority}>
                    {PRIORITY_LABELS[priority]}
                  </option>
                ))}
              </SelectField>
              <TextField
                label="Prazo"
                type="date"
                value={card.dueDate ?? ''}
                disabled={!canEdit}
                onChange={(event) => void save({ dueDate: event.target.value || null })}
              />
            </div>

            <AssigneePicker
              people={people}
              value={data.cardAssignees[card.id] ?? []}
              disabled={!canEdit}
              onChange={(ids) => void actions.assign(card.id, ids)}
            />
            <LabelPicker
              labels={data.labels}
              selected={data.cardLabels[card.id] ?? []}
              canEdit={canEdit}
              onToggle={(labelId) => void actions.toggleLabel(card.id, labelId)}
              onCreate={actions.addLabel}
            />

            <TextAreaField
              key={`${card.id}:${card.description}`}
              label="Descrição"
              rows={5}
              maxLength={10000}
              defaultValue={card.description}
              disabled={!canEdit}
              onBlur={(event) =>
                event.target.value !== card.description && void save({ description: event.target.value })
              }
            />

            <StorySection
              card={card}
              boardCards={data.cards}
              canEdit={canEdit}
              onSetParent={(parentId) => void save({ parentId })}
              onAddChild={addChild}
              onOpenCard={onOpenCard}
            />
            <ChecklistSection cardId={card.id} canEdit={canEdit} />
            <AttachmentsSection
              cardId={card.id}
              people={people}
              canEdit={canEdit}
              onCountChange={(count) => actions.setAttachmentCount(card.id, count)}
            />

            {canEdit && (
              <Button variant="danger" onClick={() => void remove()}>
                Excluir card
              </Button>
            )}
          </div>
        )}
        {tab === 'comments' && (
          <div className="bd-drawer__body" role="tabpanel">
            <CommentsTab cardId={card.id} people={people} canEdit={canEdit} />
          </div>
        )}
        {tab === 'activity' && (
          <div className="bd-drawer__body" role="tabpanel">
            <ActivityTab cardId={card.id} people={people} />
          </div>
        )}
      </aside>
    </div>
  )
}
