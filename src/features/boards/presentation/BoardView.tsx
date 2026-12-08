import { useMemo, useState } from 'react'
import {
  closestCorners,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { Link, useSearchParams } from 'react-router-dom'
import { BoardSettings } from './BoardSettings'
import { BoardToolbar } from './BoardToolbar'
import { CardDrawer } from './CardDrawer'
import { CardFace, type CardDisplay } from './CardTile'
import { ColumnView } from './ColumnView'
import { ImportCardsPanel } from './ImportCardsPanel'
import { ShareBoardPanel } from './ShareBoardPanel'
import type { BoardScreenActions } from './use-board-screen'
import { usePersistedFlag } from './use-persisted-flag'
import { cardsOfColumn, childCounts, type BoardData } from '../domain/board-data'
import { filterCards, isFiltering, NO_FILTER, type CardFilter } from '../domain/card-filters'
import { toIsoDate } from '../domain/card'
import { planMove, type DropTarget } from '../domain/drag'
import type { Person } from '../domain/person'
import { useAccess } from '@/features/access-control'
import { Alert, Button } from '@/shared/ui'

function AddColumn({ onAdd }: { onAdd: (title: string) => Promise<boolean> }) {
  const [adding, setAdding] = useState(false)
  const [title, setTitle] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit() {
    if (busy) return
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
      <Button variant="secondary" onClick={() => setAdding(true)} className="bd-add-column">
        + Nova coluna
      </Button>
    )
  }
  return (
    <div className="bd-column bd-column--new">
      <input
        className="ds-input"
        aria-label="Nome da coluna"
        autoFocus
        maxLength={60}
        value={title}
        placeholder="Nome da coluna"
        onChange={(event) => setTitle(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') void submit()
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

interface BoardViewProps {
  data: BoardData
  people: readonly Person[]
  problem: string | null
  actions: BoardScreenActions
  /** De onde o quadro é aberto: o painel da equipe ou a área do convidado. */
  basePath?: string
  /** Mostra o "← Quadros" (o convidado de um único quadro não tem para onde voltar). */
  showBack?: boolean
}

/** O quadro: colunas com cards arrastáveis, filtros, configurações e o painel de detalhe do card. */
export function BoardView({
  data,
  people,
  problem,
  actions,
  basePath = '/painel/quadros',
  showBack = true,
}: BoardViewProps) {
  const { policy, profile } = useAccess()
  const canEdit = policy.can('quadros', 2)
  const [filter, setFilter] = useState<CardFilter>(NO_FILTER)
  const [hideSubtasks, toggleHideSubtasks] = usePersistedFlag('boards:hide-subtasks')
  const [showLabelText, toggleLabelText] = usePersistedFlag('boards:label-text')
  const [today] = useState(() => toIsoDate(new Date()))
  // `?card=<id>` abre o card já aberto (vem da visão "Todos os cards").
  const [params] = useSearchParams()
  const [openCardId, setOpenCardId] = useState<string | null>(() => params.get('card'))
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const activeFilter = useMemo(() => ({ ...filter, hideSubtasks }), [filter, hideSubtasks])
  const visible = useMemo(() => filterCards(data, activeFilter), [data, activeFilter])
  const display: CardDisplay = {
    labels: data.labels,
    cardLabels: data.cardLabels,
    cardAssignees: data.cardAssignees,
    cardAttachments: data.cardAttachments,
    people,
    childCounts: childCounts(data.cards),
    showLabelText,
    today,
  }
  const dragging = data.cards.find((card) => card.id === draggingId)
  const openCard = data.cards.find((card) => card.id === openCardId)

  function handleDragEnd({ active, over }: DragEndEvent) {
    setDraggingId(null)
    if (!over) return
    const target: DropTarget =
      over.data.current?.type === 'card'
        ? { kind: 'card', cardId: String(over.id) }
        : { kind: 'column', columnId: String(over.id) }
    const plan = planMove(data.cards, String(active.id), target)
    if (plan) void actions.moveCard(plan)
  }

  function deleteColumn(columnId: string, title: string) {
    const count = data.cards.filter((card) => card.columnId === columnId).length
    const message =
      count > 0
        ? `A coluna “${title}” tem ${count} card${count === 1 ? '' : 's'}. Excluir mesmo assim? Os cards dela também serão excluídos.`
        : `Excluir a coluna “${title}”?`
    if (window.confirm(message)) void actions.removeColumn(columnId)
  }

  return (
    <div className="bd-board" style={{ '--board-color': data.board.color } as React.CSSProperties}>
      <header className="bd-page__head">
        <div>
          {showBack && (
            <Link to={basePath} className="bd-back">
              ← Quadros
            </Link>
          )}
          <h1>{data.board.title}</h1>
          {data.board.description && <p className="bd-muted">{data.board.description}</p>}
          {data.board.accessLink && (
            <a href={data.board.accessLink} target="_blank" rel="noreferrer noopener">
              Link de acesso
            </a>
          )}
        </div>
        {canEdit && (
          <div className="ds-actions">
            <Button
              variant="secondary"
              onClick={() => setShareOpen((open) => !open)}
              aria-expanded={shareOpen}
            >
              Compartilhar
            </Button>
            <Button
              variant="secondary"
              onClick={() => setImportOpen((open) => !open)}
              aria-expanded={importOpen}
            >
              Importar lista
            </Button>
            <Button
              variant="secondary"
              onClick={() => setSettingsOpen((open) => !open)}
              aria-expanded={settingsOpen}
            >
              Configurações
            </Button>
          </div>
        )}
      </header>

      {settingsOpen && (
        <BoardSettings board={data.board} onSave={actions.saveBoard} onClose={() => setSettingsOpen(false)} />
      )}
      {shareOpen && <ShareBoardPanel boardId={data.board.id} onClose={() => setShareOpen(false)} />}
      {importOpen && (
        <ImportCardsPanel
          data={data}
          people={people}
          today={today}
          onClose={() => setImportOpen(false)}
          onCreate={async (drafts) => {
            const result = await actions.importCards(drafts)
            if (!result.ok) return { ok: false, message: result.error.message }
            setImportOpen(false)
            setNotice(
              `${result.value} card${result.value === 1 ? '' : 's'} criado${result.value === 1 ? '' : 's'}.`,
            )
            return { ok: true, count: result.value }
          }}
        />
      )}
      {notice && (
        <Alert tone="success">
          {notice}{' '}
          <Button variant="ghost" size="sm" onClick={() => setNotice(null)}>
            Dispensar
          </Button>
        </Alert>
      )}
      {problem && (
        <Alert tone="danger">
          {problem}{' '}
          <Button variant="ghost" size="sm" onClick={actions.dismissProblem}>
            Dispensar
          </Button>
        </Alert>
      )}

      <BoardToolbar
        filter={activeFilter}
        onFilter={(patch) => setFilter((current) => ({ ...current, ...patch }))}
        people={people}
        labels={data.labels}
        myId={profile.id}
        showLabelText={showLabelText}
        onToggleLabelText={toggleLabelText}
        onToggleSubtasks={toggleHideSubtasks}
      />
      {isFiltering(filter) && (
        <p className="bd-muted" role="status">
          Mostrando {visible.length} de {data.cards.length} cards.
        </p>
      )}

      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={({ active }) => setDraggingId(String(active.id))}
        onDragCancel={() => setDraggingId(null)}
        onDragEnd={handleDragEnd}
      >
        <div className="bd-columns">
          {data.columns.map((column) => (
            <ColumnView
              key={column.id}
              column={column}
              cards={cardsOfColumn(visible, column.id)}
              display={display}
              canEdit={canEdit}
              onOpenCard={setOpenCardId}
              onAddCard={async (title) => (await actions.addCard(column.id, title)).ok}
              onRename={(title) => void actions.renameColumn(column.id, title)}
              onToggleDone={() => void actions.setColumnDone(column.id, !column.isDone)}
              onDelete={() => deleteColumn(column.id, column.title)}
            />
          ))}
          {canEdit && <AddColumn onAdd={actions.addColumn} />}
        </div>
        <DragOverlay>
          {dragging && (
            <div className="bd-card bd-card--overlay">
              <CardFace card={dragging} display={display} />
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {openCard && (
        <CardDrawer
          card={openCard}
          data={data}
          people={people}
          canEdit={canEdit}
          actions={actions}
          onOpenCard={setOpenCardId}
          onClose={() => setOpenCardId(null)}
        />
      )}
    </div>
  )
}
