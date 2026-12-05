import type { BoardRepository } from './ports'
import type { AllBoardsData } from '../domain/all-cards'
import type { BoardData } from '../domain/board-data'
import type { Board, BoardDraft, BoardSummary } from '../domain/board'
import { DEFAULT_COLUMNS, nextColumnColor, type BoardColumn } from '../domain/column'
import type { BoardLabel } from '../domain/label'
import type { Person } from '../domain/person'
import { positionAtEnd } from '../domain/position'
import { parseBoardDraft, parseColumnTitle, parseLabel } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface BoardUseCases {
  list(): Promise<Result<BoardSummary[]>>
  load(id: string): Promise<Result<BoardData>>
  loadAll(): Promise<Result<AllBoardsData>>
  people(boardId?: string): Promise<Result<Person[]>>
  /** Registra a entrada do convidado no quadro (erros são ignorados: contar visita nunca atrapalha a leitura). */
  visit(boardId: string): Promise<void>
  /** Cria o quadro com as colunas sugeridas para o tipo; devolve o id. */
  create(draft: BoardDraft): Promise<Result<string>>
  update(id: string, draft: BoardDraft): Promise<Result<Board>>
  archive(id: string): Promise<Result<void>>
  addColumn(boardId: string, title: string, existing: readonly BoardColumn[]): Promise<Result<BoardColumn>>
  renameColumn(id: string, title: string): Promise<Result<string>>
  setColumnDone(id: string, isDone: boolean): Promise<Result<void>>
  removeColumn(id: string): Promise<Result<void>>
  addLabel(boardId: string, name: string, color: string): Promise<Result<BoardLabel>>
}

/** Casos de uso dos quadros, colunas e rótulos. Validam cedo; a decisão final (RLS) é do banco. */
export function createBoardUseCases(deps: { boards: BoardRepository }): BoardUseCases {
  const { boards } = deps
  return {
    list: () => boards.listBoards(),
    load: (id) => boards.loadBoard(id),
    loadAll: () => boards.loadAll(),
    people: (boardId) => boards.listPeople(boardId),
    async visit(boardId) {
      await boards.recordVisit(boardId)
    },

    async create(draft) {
      const parsed = parseBoardDraft(draft)
      if (!parsed.ok) return parsed
      return boards.createBoard(parsed.value, DEFAULT_COLUMNS[parsed.value.type])
    },

    async update(id, draft) {
      const parsed = parseBoardDraft(draft)
      if (!parsed.ok) return parsed
      return boards.updateBoard(id, parsed.value)
    },

    archive: (id) => boards.archiveBoard(id),

    async addColumn(boardId, title, existing) {
      const parsed = parseColumnTitle(title)
      if (!parsed.ok) return parsed
      return boards.createColumn(boardId, {
        title: parsed.value,
        color: nextColumnColor(existing),
        position: positionAtEnd(existing),
      })
    },

    async renameColumn(id, title) {
      const parsed = parseColumnTitle(title)
      if (!parsed.ok) return parsed
      const saved = await boards.updateColumn(id, { title: parsed.value })
      return saved.ok ? parsed : saved
    },

    setColumnDone: (id, isDone) => boards.updateColumn(id, { isDone }),
    removeColumn: (id) => boards.deleteColumn(id),

    async addLabel(boardId, name, color) {
      const parsed = parseLabel(name, color)
      if (!parsed.ok) return parsed
      return boards.createLabel(boardId, parsed.value.name, parsed.value.color)
    },
  }
}
