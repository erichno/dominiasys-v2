import type { BoardType } from './board'

export interface BoardColumn {
  readonly id: string
  readonly boardId: string
  readonly title: string
  readonly color: string
  readonly position: number
  /** Entrar nesta coluna marca o card como concluído. */
  readonly isDone: boolean
}

export interface ColumnSeed {
  readonly title: string
  readonly color: string
  readonly isDone?: boolean
}

/** Colunas sugeridas ao criar o quadro — é só isso que diferencia "Kanban" de "Scrum" (sem sprints). */
export const DEFAULT_COLUMNS: Readonly<Record<BoardType, readonly ColumnSeed[]>> = {
  kanban: [
    { title: 'A fazer', color: '#9ca3af' },
    { title: 'Em andamento', color: '#38bdf8' },
    { title: 'Concluído', color: '#10b981', isDone: true },
  ],
  scrum: [
    { title: 'Backlog', color: '#9ca3af' },
    { title: 'A fazer', color: '#64748b' },
    { title: 'Em andamento', color: '#38bdf8' },
    { title: 'Revisão', color: '#f59e0b' },
    { title: 'Concluído', color: '#10b981', isDone: true },
  ],
}

export const COLUMN_PALETTE: readonly string[] = [
  '#9ca3af',
  '#38bdf8',
  '#2563eb',
  '#10b981',
  '#f59e0b',
  '#ef4444',
]

/** Primeira cor da paleta que nenhuma coluna usa; só repete quando todas já estão em uso. */
export function nextColumnColor(existing: readonly BoardColumn[]): string {
  const used = new Set(existing.map((column) => column.color))
  return (
    COLUMN_PALETTE.find((color) => !used.has(color)) ??
    COLUMN_PALETTE[existing.length % COLUMN_PALETTE.length] ??
    '#9ca3af'
  )
}
