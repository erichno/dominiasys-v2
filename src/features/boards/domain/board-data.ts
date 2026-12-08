import type { Board } from './board'
import type { Card, CardChanges } from './card'
import type { BoardColumn } from './column'
import type { BoardLabel } from './label'

/** Tudo o que a tela de um quadro precisa, carregado de uma vez. Atualizações são funções puras abaixo. */
export interface BoardData {
  readonly board: Board
  readonly columns: readonly BoardColumn[]
  readonly labels: readonly BoardLabel[]
  readonly cards: readonly Card[]
  /** card → rótulos aplicados. */
  readonly cardLabels: Readonly<Record<string, readonly string[]>>
  /** card → responsáveis. */
  readonly cardAssignees: Readonly<Record<string, readonly string[]>>
  /** card → quantos anexos tem (só os que têm; sem entrada = nenhum). */
  readonly cardAttachments: Readonly<Record<string, number>>
}

export const cardsOfColumn = (cards: readonly Card[], columnId: string): Card[] =>
  cards.filter((card) => card.columnId === columnId).sort((a, b) => a.position - b.position)

/** Quantos cards filhos cada história tem. */
export function childCounts(cards: readonly Card[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const card of cards) if (card.parentId) counts[card.parentId] = (counts[card.parentId] ?? 0) + 1
  return counts
}

export const findCard = (data: BoardData, id: string): Card | undefined =>
  data.cards.find((card) => card.id === id)

const mapCard = (data: BoardData, id: string, update: (card: Card) => Card): BoardData => ({
  ...data,
  cards: data.cards.map((card) => (card.id === id ? update(card) : card)),
})

export const withBoard = (data: BoardData, changes: Partial<Board>): BoardData => ({
  ...data,
  board: { ...data.board, ...changes },
})

export const withCardAdded = (data: BoardData, card: Card): BoardData => ({
  ...data,
  cards: [...data.cards, card],
})

export const withCardChanged = (data: BoardData, id: string, changes: CardChanges): BoardData =>
  mapCard(data, id, (card) => ({ ...card, ...changes }))

/** Remove o card; os filhos dele continuam, só deixam de ter pai (é o que o banco faz). */
export function withCardRemoved(data: BoardData, id: string): BoardData {
  const { [id]: _labels, ...cardLabels } = data.cardLabels
  const { [id]: _assignees, ...cardAssignees } = data.cardAssignees
  const { [id]: _attachments, ...cardAttachments } = data.cardAttachments
  return {
    ...data,
    cards: data.cards
      .filter((card) => card.id !== id)
      .map((card) => (card.parentId === id ? { ...card, parentId: null } : card)),
    cardLabels,
    cardAssignees,
    cardAttachments,
  }
}

export const withColumnAdded = (data: BoardData, column: BoardColumn): BoardData => ({
  ...data,
  columns: [...data.columns, column].sort((a, b) => a.position - b.position),
})

export const withColumnChanged = (
  data: BoardData,
  id: string,
  changes: Partial<Pick<BoardColumn, 'title' | 'color' | 'isDone'>>,
): BoardData => ({
  ...data,
  columns: data.columns.map((column) => (column.id === id ? { ...column, ...changes } : column)),
})

/** Remove a coluna e os cards dela (cascata do banco). */
export function withColumnRemoved(data: BoardData, id: string): BoardData {
  const removed = new Set(data.cards.filter((card) => card.columnId === id).map((card) => card.id))
  return [...removed].reduce(withCardRemoved, {
    ...data,
    columns: data.columns.filter((column) => column.id !== id),
  })
}

export const withLabelAdded = (data: BoardData, label: BoardLabel): BoardData => ({
  ...data,
  labels: [...data.labels, label],
})

export const withCardLabels = (data: BoardData, cardId: string, labelIds: readonly string[]): BoardData => ({
  ...data,
  cardLabels: { ...data.cardLabels, [cardId]: labelIds },
})

export const withCardAssignees = (
  data: BoardData,
  cardId: string,
  personIds: readonly string[],
): BoardData => ({
  ...data,
  cardAssignees: { ...data.cardAssignees, [cardId]: personIds },
})

/** Atualiza quantos anexos o card tem (zero tira a entrada). */
export function withCardAttachments(data: BoardData, cardId: string, count: number): BoardData {
  if ((data.cardAttachments[cardId] ?? 0) === count) return data
  const { [cardId]: _previous, ...others } = data.cardAttachments
  return { ...data, cardAttachments: count > 0 ? { ...others, [cardId]: count } : others }
}

/**
 * Reflete na tela um card movido (antes de o servidor confirmar). Entrar numa coluna "concluído" marca a
 * conclusão e sair dela limpa — o banco faz o mesmo; `now` vem de fora para a função continuar pura.
 */
export function withCardMoved(
  data: BoardData,
  move: { readonly cardId: string; readonly columnId: string; readonly position: number },
  now: string,
): BoardData {
  const target = data.columns.find((column) => column.id === move.columnId)
  return mapCard(data, move.cardId, (card) => {
    const changedColumn = card.columnId !== move.columnId
    const completedAt = !changedColumn ? card.completedAt : target?.isDone ? now : null
    return { ...card, columnId: move.columnId, position: move.position, completedAt }
  })
}
