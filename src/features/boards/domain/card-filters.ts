import type { BoardData } from './board-data'
import type { Card, CardType } from './card'

export interface CardFilter {
  readonly search: string
  readonly assigneeId: string
  readonly type: CardType | ''
  readonly labelId: string
  readonly hideSubtasks: boolean
}

export const NO_FILTER: CardFilter = {
  search: '',
  assigneeId: '',
  type: '',
  labelId: '',
  hideSubtasks: false,
}

export const isFiltering = (filter: CardFilter): boolean =>
  filter.search.trim() !== '' || filter.assigneeId !== '' || filter.type !== '' || filter.labelId !== ''

/** Cards que passam em todos os filtros ativos. A busca casa com o título ou com o número (#12 ou 12). */
export function filterCards(
  data: Pick<BoardData, 'cards' | 'cardAssignees' | 'cardLabels'>,
  filter: CardFilter,
): Card[] {
  const term = filter.search.trim().replace(/^#/, '').toLowerCase()
  return data.cards.filter((card) => {
    if (filter.hideSubtasks && card.parentId) return false
    if (term && !card.title.toLowerCase().includes(term) && !String(card.number).includes(term)) return false
    if (filter.assigneeId && !data.cardAssignees[card.id]?.includes(filter.assigneeId)) return false
    if (filter.type && card.type !== filter.type) return false
    if (filter.labelId && !data.cardLabels[card.id]?.includes(filter.labelId)) return false
    return true
  })
}
