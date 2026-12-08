import type { Board } from './board'
import type { Card, CardType } from './card'
import type { BoardColumn } from './column'
import type { BoardLabel } from './label'

/** Tudo de todos os quadros (não arquivados) que a pessoa enxerga, para a visão geral. */
export interface AllBoardsData {
  readonly boards: readonly Board[]
  readonly columns: readonly BoardColumn[]
  readonly labels: readonly BoardLabel[]
  readonly cards: readonly Card[]
  readonly cardLabels: Readonly<Record<string, readonly string[]>>
  readonly cardAssignees: Readonly<Record<string, readonly string[]>>
  readonly cardAttachments: Readonly<Record<string, number>>
}

/** Chave para juntar nomes iguais entre quadros: sem acento, sem caixa, sem espaços nas pontas. */
export const nameKey = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

/** Uma coluna da visão geral: reúne as colunas de mesmo nome de todos os quadros. */
export interface MergedColumn {
  readonly key: string
  readonly title: string
  readonly color: string
  /** Alguma das colunas reunidas é de concluídos. */
  readonly done: boolean
  readonly columnIds: readonly string[]
}

/**
 * Colunas da visão geral. Os quadros não têm as mesmas colunas, então reúne pelo nome. A ordem vem da posição
 * relativa do nome dentro do quadro (primeira = 0, última = 1) e a média decide: "Backlog" e "A fazer" ficam à
 * esquerda, "Concluído" à direita, mesmo que um quadro tenha mais colunas que o outro.
 */
export function mergeColumns(columns: readonly BoardColumn[]): MergedColumn[] {
  const byBoard = new Map<string, BoardColumn[]>()
  for (const column of columns) byBoard.set(column.boardId, [...(byBoard.get(column.boardId) ?? []), column])

  interface Group {
    color: string
    done: boolean
    columnIds: string[]
    relative: number[]
    titles: Map<string, number>
  }
  const groups = new Map<string, Group>()
  for (const list of byBoard.values()) {
    const sorted = [...list].sort((a, b) => a.position - b.position)
    sorted.forEach((column, index) => {
      const key = nameKey(column.title)
      const group = groups.get(key) ?? {
        color: column.color,
        done: false,
        columnIds: [],
        relative: [],
        titles: new Map<string, number>(),
      }
      group.columnIds.push(column.id)
      group.done ||= column.isDone
      group.relative.push(sorted.length > 1 ? index / (sorted.length - 1) : 0.5)
      group.titles.set(column.title, (group.titles.get(column.title) ?? 0) + 1)
      groups.set(key, group)
    })
  }

  return [...groups.entries()]
    .map(([key, group]) => {
      // Nome mais usado entre os quadros (empate: o que apareceu primeiro).
      const title = [...group.titles.entries()].sort((a, b) => b[1] - a[1])[0]![0]
      const order = group.relative.reduce((sum, value) => sum + value, 0) / group.relative.length
      return {
        order,
        column: { key, title, color: group.color, done: group.done, columnIds: group.columnIds },
      }
    })
    .sort((a, b) => a.order - b.order || a.column.title.localeCompare(b.column.title, 'pt-BR'))
    .map((entry) => entry.column)
}

export interface AllCardsFilter {
  readonly search: string
  /** Quadros marcados; vazio = todos. */
  readonly boardIds: readonly string[]
  readonly assigneeId: string
  readonly type: CardType | ''
  /** Nome do rótulo normalizado (rótulos são de cada quadro; o mesmo nome em vários quadros conta junto). */
  readonly labelKey: string
  readonly hideSubtasks: boolean
}

export const NO_ALL_FILTER: AllCardsFilter = {
  search: '',
  boardIds: [],
  assigneeId: '',
  type: '',
  labelKey: '',
  hideSubtasks: false,
}

export const isFilteringAll = (filter: AllCardsFilter): boolean =>
  filter.search.trim() !== '' ||
  filter.boardIds.length > 0 ||
  filter.assigneeId !== '' ||
  filter.type !== '' ||
  filter.labelKey !== ''

/** Cards que passam em todos os filtros. A busca casa com o título ou com o número (#12 ou 12). */
export function filterAllCards(data: AllBoardsData, filter: AllCardsFilter): Card[] {
  const term = filter.search.trim().replace(/^#/, '').toLowerCase()
  const labelName = new Map(data.labels.map((label) => [label.id, nameKey(label.name)]))
  return data.cards.filter((card) => {
    if (filter.boardIds.length > 0 && !filter.boardIds.includes(card.boardId)) return false
    if (filter.hideSubtasks && card.parentId) return false
    if (term && !card.title.toLowerCase().includes(term) && !String(card.number).includes(term)) return false
    if (filter.assigneeId && !data.cardAssignees[card.id]?.includes(filter.assigneeId)) return false
    if (filter.type && card.type !== filter.type) return false
    if (
      filter.labelKey &&
      !(data.cardLabels[card.id] ?? []).some((id) => labelName.get(id) === filter.labelKey)
    ) {
      return false
    }
    return true
  })
}

/** Rótulos para o filtro: um por nome, mesmo que existam em vários quadros. */
export function labelOptions(
  data: Pick<AllBoardsData, 'labels'>,
  boardIds: readonly string[],
): { key: string; name: string }[] {
  const seen = new Map<string, string>()
  for (const label of data.labels) {
    if (boardIds.length > 0 && !boardIds.includes(label.boardId)) continue
    const key = nameKey(label.name)
    if (!seen.has(key)) seen.set(key, label.name)
  }
  return [...seen.entries()]
    .map(([key, name]) => ({ key, name }))
    .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

/** Cards de uma coluna reunida: por quadro (na ordem da lista de quadros) e, dentro dele, pela posição. */
export function cardsOfMerged(
  cards: readonly Card[],
  column: MergedColumn,
  boards: readonly Board[],
): Card[] {
  const ids = new Set(column.columnIds)
  const rank = new Map(boards.map((board, index) => [board.id, index]))
  return cards
    .filter((card) => ids.has(card.columnId))
    .sort((a, b) => (rank.get(a.boardId) ?? 0) - (rank.get(b.boardId) ?? 0) || a.position - b.position)
}

/** Andamento por quadro, para o resumo no topo da visão geral. */
export interface BoardProgress {
  readonly board: Board
  readonly total: number
  readonly done: number
  readonly overdue: number
}

export function progressByBoard(data: AllBoardsData, today: string): BoardProgress[] {
  return data.boards.map((board) => {
    const mine = data.cards.filter((card) => card.boardId === board.id)
    return {
      board,
      total: mine.length,
      done: mine.filter((card) => card.completedAt).length,
      overdue: mine.filter((card) => !card.completedAt && card.dueDate !== null && card.dueDate < today)
        .length,
    }
  })
}
