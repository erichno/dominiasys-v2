export type BoardType = 'kanban' | 'scrum'

export const BOARD_TYPES: readonly BoardType[] = ['kanban', 'scrum']
export const BOARD_TYPE_LABELS: Readonly<Record<BoardType, string>> = { kanban: 'Kanban', scrum: 'Scrum' }

export interface Board {
  readonly id: string
  readonly title: string
  readonly description: string
  readonly type: BoardType
  readonly color: string
  readonly accessLink: string | null
  readonly archived: boolean
  readonly createdAt: string
}

/** Quadro na listagem, com o andamento. */
export interface BoardSummary extends Board {
  readonly cardCount: number
  readonly doneCount: number
}

/** O que a pessoa informa ao criar/editar um quadro. */
export interface BoardDraft {
  readonly title: string
  readonly description: string
  readonly type: BoardType
  readonly color: string
  readonly accessLink: string | null
}

export const DEFAULT_BOARD_COLOR = '#2563eb'

export const EMPTY_BOARD_DRAFT: BoardDraft = {
  title: '',
  description: '',
  type: 'kanban',
  color: DEFAULT_BOARD_COLOR,
  accessLink: null,
}
