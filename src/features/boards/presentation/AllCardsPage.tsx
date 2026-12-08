import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useBoards } from './boards-context'
import { CardFace, type CardDisplay } from './CardTile'
import { usePersistedFlag } from './use-persisted-flag'
import {
  cardsOfMerged,
  filterAllCards,
  isFilteringAll,
  labelOptions,
  mergeColumns,
  NO_ALL_FILTER,
  progressByBoard,
  type AllBoardsData,
  type AllCardsFilter,
} from '../domain/all-cards'
import { childCounts } from '../domain/board-data'
import { CARD_TYPE_LABELS, CARD_TYPES, isOverdue, toIsoDate, type CardType } from '../domain/card'
import type { Person } from '../domain/person'
import { useAccess } from '@/features/access-control'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Spinner, SelectField, TextField } from '@/shared/ui'

/** Pessoas dos quadros marcados (todas, se nenhum estiver marcado). Só existem as que aparecem em algum card. */
function peopleOf(data: AllBoardsData, people: readonly Person[], boardIds: readonly string[]): Person[] {
  const cardsInScope = new Set(
    data.cards.filter((card) => boardIds.length === 0 || boardIds.includes(card.boardId)).map((c) => c.id),
  )
  const used = new Set<string>()
  for (const [cardId, ids] of Object.entries(data.cardAssignees)) {
    if (cardsInScope.has(cardId)) for (const id of ids) used.add(id)
  }
  return people.filter((person) => used.has(person.id))
}

function AllCards({ data, people }: { data: AllBoardsData; people: readonly Person[] }) {
  const { profile } = useAccess()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<AllCardsFilter>(NO_ALL_FILTER)
  const [hideSubtasks, toggleHideSubtasks] = usePersistedFlag('boards:hide-subtasks')
  const [showLabelText, toggleLabelText] = usePersistedFlag('boards:label-text')
  const [today] = useState(() => toIsoDate(new Date()))

  const active = useMemo(() => ({ ...filter, hideSubtasks }), [filter, hideSubtasks])
  const merged = useMemo(() => mergeColumns(data.columns), [data.columns])
  const visible = useMemo(() => filterAllCards(data, active), [data, active])
  const labels = useMemo(() => labelOptions(data, filter.boardIds), [data, filter.boardIds])
  const filterPeople = useMemo(() => peopleOf(data, people, filter.boardIds), [data, people, filter.boardIds])
  const progress = useMemo(() => progressByBoard(data, today), [data, today])
  const boardById = useMemo(() => new Map(data.boards.map((board) => [board.id, board])), [data.boards])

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
  const set = (patch: Partial<AllCardsFilter>) => setFilter((current) => ({ ...current, ...patch }))
  const mine = filter.assigneeId === profile.id
  const filtering = isFilteringAll(filter)
  const overdue = visible.filter((card) => isOverdue(card, today)).length
  const boardsShown = new Set(visible.map((card) => card.boardId)).size

  function toggleBoard(id: string) {
    const boardIds = filter.boardIds.includes(id)
      ? filter.boardIds.filter((other) => other !== id)
      : [...filter.boardIds, id]
    // O que estava escolhido só vale se ainda existir entre os quadros marcados.
    const stillLabel = labelOptions(data, boardIds).some((label) => label.key === filter.labelKey)
    const stillPerson = peopleOf(data, people, boardIds).some((person) => person.id === filter.assigneeId)
    set({
      boardIds,
      labelKey: stillLabel ? filter.labelKey : '',
      assigneeId: stillPerson ? filter.assigneeId : '',
    })
  }

  if (data.boards.length === 0) {
    return (
      <Alert tone="info">
        Nenhum quadro disponível. Quando houver quadros, os cards deles aparecem aqui.
      </Alert>
    )
  }

  return (
    <>
      <div className="bd-boardchips" role="group" aria-label="Filtrar por quadro">
        {progress.map(({ board, total, done, overdue: late }) => (
          <button
            key={board.id}
            type="button"
            className="bd-chip bd-boardchip"
            aria-pressed={filter.boardIds.includes(board.id)}
            style={{ '--board-color': board.color } as React.CSSProperties}
            onClick={() => toggleBoard(board.id)}
          >
            <i aria-hidden="true" />
            {board.title}
            <small>
              {done}/{total}
              {late > 0 && (
                <span className="bd-boardchip__late">
                  {' '}
                  · {late} atrasado{late === 1 ? '' : 's'}
                </span>
              )}
            </small>
          </button>
        ))}
      </div>

      <div className="bd-toolbar" role="search" aria-label="Filtros dos cards">
        <TextField
          label="Buscar"
          type="search"
          placeholder="Buscar por título ou #número"
          value={filter.search}
          onChange={(event) => set({ search: event.target.value })}
        />
        <div className="bd-toolbar__more" style={{ display: 'contents' }}>
          <button
            type="button"
            className="bd-chip"
            aria-pressed={mine}
            onClick={() => set({ assigneeId: mine ? '' : profile.id })}
          >
            Meus cards
          </button>
          <SelectField
            label="Responsável"
            value={filter.assigneeId}
            onChange={(event) => set({ assigneeId: event.target.value })}
          >
            <option value="">Todos os responsáveis</option>
            {filterPeople.map((person) => (
              <option key={person.id} value={person.id}>
                {person.fullName ?? '—'}
              </option>
            ))}
          </SelectField>
          <SelectField
            label="Tipo"
            value={filter.type}
            onChange={(event) => set({ type: event.target.value as CardType | '' })}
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
            value={filter.labelKey}
            onChange={(event) => set({ labelKey: event.target.value })}
          >
            <option value="">Todos os rótulos</option>
            {labels.map((label) => (
              <option key={label.key} value={label.key}>
                {label.name}
              </option>
            ))}
          </SelectField>
          <button type="button" className="bd-chip" aria-pressed={showLabelText} onClick={toggleLabelText}>
            Texto dos rótulos
          </button>
          <button type="button" className="bd-chip" aria-pressed={hideSubtasks} onClick={toggleHideSubtasks}>
            Sem subtarefas
          </button>
        </div>
      </div>

      <p className="bd-muted" role="status">
        <strong>{visible.length}</strong> {visible.length === 1 ? 'card' : 'cards'} em{' '}
        <strong>{boardsShown}</strong> {boardsShown === 1 ? 'quadro' : 'quadros'}
        {overdue > 0 && (
          <>
            {' '}
            ·{' '}
            <strong className="bd-boardchip__late">
              {overdue} atrasado{overdue === 1 ? '' : 's'}
            </strong>
          </>
        )}
        {filtering && (
          <>
            {' '}
            ·{' '}
            <button type="button" className="bd-linkbutton" onClick={() => setFilter(NO_ALL_FILTER)}>
              Limpar filtros
            </button>
          </>
        )}
      </p>

      <div className="bd-columns">
        {merged.map((column) => {
          const cards = cardsOfMerged(visible, column, data.boards)
          return (
            <section key={column.key} className="bd-column" aria-label={`Coluna ${column.title}`}>
              <header
                className="bd-column__head"
                style={{ '--column-color': column.color } as React.CSSProperties}
              >
                <h2 className="bd-column__title">{column.title}</h2>
                <span className="bd-column__count" aria-label={`${cards.length} cards`}>
                  {cards.length}
                </span>
                {column.done && (
                  <span className="bd-column__done" title="Cards desta coluna contam como concluídos">
                    ✓
                  </span>
                )}
              </header>
              <div className="bd-column__body">
                {cards.map((card) => {
                  const board = boardById.get(card.boardId)
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`bd-card bd-card--static${card.parentId ? ' bd-card--child' : ''}`}
                      onClick={() => navigate(`/painel/quadros/${card.boardId}?card=${card.id}`)}
                    >
                      {board && data.boards.length > 1 && (
                        <span
                          className="bd-card__board"
                          style={{ '--board-color': board.color } as React.CSSProperties}
                        >
                          <i aria-hidden="true" />
                          {board.title}
                        </span>
                      )}
                      <CardFace card={card} display={display} />
                    </button>
                  )
                })}
                {cards.length === 0 && (
                  <p className="bd-column__empty">
                    {filtering ? 'Nenhum card com esses filtros' : 'Sem cards'}
                  </p>
                )}
              </div>
            </section>
          )
        })}
      </div>
    </>
  )
}

/** Rota /painel/quadros/todos: os cards de todos os quadros juntos, para ter a visão geral das ações. */
export default function AllCardsPage() {
  const { boards } = useBoards()
  const { state } = useLoad(async () => {
    const [all, people] = await Promise.all([boards.loadAll(), boards.people()])
    if (!all.ok) return all
    return { ok: true as const, value: { data: all.value, people: people.ok ? people.value : [] } }
  }, [boards])

  return (
    <div className="bd-page">
      <header className="bd-page__head">
        <div>
          <Link to="/painel/quadros" className="bd-back">
            ← Quadros
          </Link>
          <h1>Todos os cards</h1>
          <p className="bd-muted">
            Os cards de todos os quadros num só lugar. As colunas de mesmo nome (“A fazer”, “Concluído”…) são
            reunidas. Clique num card para abri-lo no quadro dele.
          </p>
        </div>
      </header>
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && <AllCards data={state.value.data} people={state.value.people} />}
    </div>
  )
}
