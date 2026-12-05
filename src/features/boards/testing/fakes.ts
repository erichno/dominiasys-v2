// Adaptadores EM MEMÓRIA das portas — o que a arquitetura hexagonal permite: testar casos de uso e telas
// sem Supabase, sem rede e sem Docker.
import { createBoardUseCases } from '../application/board-use-cases'
import { createCardImportUseCases } from '../application/card-import-use-cases'
import { createCardUseCases } from '../application/card-use-cases'
import type {
  BoardRepository,
  CardImportGateway,
  CardRepository,
  NewCard,
  NewColumn,
} from '../application/ports'
import type { BoardsServices } from '../application/services'
import type { CardActivity } from '../domain/activity'
import type { Board, BoardDraft, BoardSummary } from '../domain/board'
import type { BoardData } from '../domain/board-data'
import type { Card, CardChanges } from '../domain/card'
import type { ChecklistItem } from '../domain/checklist'
import type { BoardColumn, ColumnSeed } from '../domain/column'
import type { CardComment } from '../domain/comment'
import type { BoardLabel } from '../domain/label'
import type { ImportContext, NewImportedCard } from '../domain/import-cards'
import type { Person } from '../domain/person'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const person = (id: string, fullName: string | null = id): Person => ({ id, fullName, role: 'staff' })

export const board = (overrides: Partial<Board> = {}): Board => ({
  id: 'board-1',
  title: 'Produto',
  description: '',
  type: 'kanban',
  color: '#2563eb',
  accessLink: null,
  archived: false,
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export const column = (overrides: Partial<BoardColumn> = {}): BoardColumn => ({
  id: 'col-1',
  boardId: 'board-1',
  title: 'A fazer',
  color: '#9ca3af',
  position: 1024,
  isDone: false,
  ...overrides,
})

export const card = (overrides: Partial<Card> = {}): Card => ({
  id: 'card-1',
  boardId: 'board-1',
  columnId: 'col-1',
  number: 1,
  title: 'Escrever testes',
  description: '',
  type: 'tarefa',
  priority: 'medium',
  dueDate: null,
  position: 1024,
  completedAt: null,
  parentId: null,
  ...overrides,
})

export const boardData = (overrides: Partial<BoardData> = {}): BoardData => ({
  board: board(),
  columns: [
    column(),
    column({ id: 'col-2', title: 'Concluído', position: 2048, isDone: true, color: '#10b981' }),
  ],
  labels: [],
  cards: [],
  cardLabels: {},
  cardAssignees: {},
  ...overrides,
})

const failure = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Repositório de quadros em memória. `failWith` faz a próxima chamada falhar (para testar o caminho de erro). */
export class InMemoryBoardRepository implements BoardRepository {
  data: BoardData
  people: Person[]
  readonly calls: string[] = []
  fail = false
  private sequence = 0

  constructor(data: BoardData = boardData(), people: Person[] = []) {
    this.data = data
    this.people = people
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async listBoards(): Promise<Result<BoardSummary[]>> {
    const denied = this.record('listBoards')
    if (!denied.ok) return denied
    const cards = this.data.cards
    return ok([
      { ...this.data.board, cardCount: cards.length, doneCount: cards.filter((c) => c.completedAt).length },
    ])
  }

  async loadBoard(id: string): Promise<Result<BoardData>> {
    const denied = this.record(`loadBoard:${id}`)
    if (!denied.ok) return denied
    return id === this.data.board.id
      ? ok(this.data)
      : err(appError('board-not-found', 'Quadro não encontrado.'))
  }

  async listPeople() {
    const denied = this.record('listPeople')
    return denied.ok ? ok(this.people) : denied
  }

  async createBoard(draft: BoardDraft, columns: readonly ColumnSeed[]) {
    const denied = this.record(`createBoard:${draft.title}:${columns.map((c) => c.title).join('|')}`)
    return denied.ok ? ok(`board-${++this.sequence}`) : denied
  }

  async updateBoard(id: string, draft: BoardDraft) {
    const denied = this.record(`updateBoard:${id}`)
    if (!denied.ok) return denied
    return ok({
      ...this.data.board,
      title: draft.title,
      description: draft.description,
      type: draft.type,
      color: draft.color,
      accessLink: draft.accessLink,
    })
  }

  async archiveBoard(id: string) {
    return this.record(`archiveBoard:${id}`)
  }

  async createColumn(boardId: string, input: NewColumn): Promise<Result<BoardColumn>> {
    const denied = this.record(`createColumn:${input.title}:${input.color}:${input.position}`)
    return denied.ok ? ok(column({ id: `col-new-${++this.sequence}`, boardId, ...input })) : denied
  }

  async updateColumn(id: string, changes: Partial<Pick<BoardColumn, 'title' | 'color' | 'isDone'>>) {
    return this.record(`updateColumn:${id}:${JSON.stringify(changes)}`)
  }

  async deleteColumn(id: string) {
    return this.record(`deleteColumn:${id}`)
  }

  async createLabel(boardId: string, name: string, color: string): Promise<Result<BoardLabel>> {
    const denied = this.record(`createLabel:${name}`)
    return denied.ok ? ok({ id: `label-${++this.sequence}`, boardId, name, color }) : denied
  }
}

/** Repositório de cards em memória. */
export class InMemoryCardRepository implements CardRepository {
  readonly calls: string[] = []
  checklist: ChecklistItem[] = []
  comments: CardComment[] = []
  activity: CardActivity[] = []
  fail = false
  private sequence = 0

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async createCard(input: NewCard): Promise<Result<Card>> {
    const denied = this.record(
      `createCard:${input.title}:${input.columnId}:${input.position}:${input.type}:${input.parentId}`,
    )
    if (!denied.ok) return denied
    return ok(
      card({ id: `card-new-${++this.sequence}`, number: this.sequence, ...input, parentId: input.parentId }),
    )
  }

  /** O que foi pedido a `createMany` (para os testes conferirem). */
  imported: { boardId: string; cards: readonly NewImportedCard[] }[] = []

  async createMany(boardId: string, cards: readonly NewImportedCard[]): Promise<Result<number[]>> {
    const denied = this.record(`createMany:${boardId}:${cards.map((c) => c.title).join('|')}`)
    if (!denied.ok) return denied
    this.imported.push({ boardId, cards })
    return ok(cards.map((_, index) => 100 + index))
  }

  async updateCard(id: string, changes: CardChanges) {
    return this.record(`updateCard:${id}:${JSON.stringify(changes)}`)
  }
  async deleteCard(id: string) {
    return this.record(`deleteCard:${id}`)
  }
  async setCardLabel(cardId: string, labelId: string, on: boolean) {
    return this.record(`setCardLabel:${cardId}:${labelId}:${on}`)
  }
  async addAssignees(cardId: string, personIds: readonly string[]) {
    return this.record(`addAssignees:${cardId}:${personIds.join(',')}`)
  }
  async removeAssignees(cardId: string, personIds: readonly string[]) {
    return this.record(`removeAssignees:${cardId}:${personIds.join(',')}`)
  }

  async listChecklist() {
    const denied = this.record('listChecklist')
    return denied.ok ? ok(this.checklist) : denied
  }
  async addChecklistItem(cardId: string, title: string, position: number): Promise<Result<ChecklistItem>> {
    const denied = this.record(`addChecklistItem:${title}:${position}`)
    return denied.ok ? ok({ id: `item-${++this.sequence}`, cardId, title, done: false, position }) : denied
  }
  async setChecklistItemDone(id: string, done: boolean) {
    return this.record(`setChecklistItemDone:${id}:${done}`)
  }
  async deleteChecklistItem(id: string) {
    return this.record(`deleteChecklistItem:${id}`)
  }

  async listComments() {
    const denied = this.record('listComments')
    return denied.ok ? ok(this.comments) : denied
  }
  async addComment(cardId: string, content: string): Promise<Result<CardComment>> {
    const denied = this.record(`addComment:${content}`)
    return denied.ok
      ? ok({
          id: `comment-${++this.sequence}`,
          cardId,
          authorId: 'user-1',
          content,
          createdAt: '2026-12-04T12:00:00Z',
        })
      : denied
  }
  async deleteComment(id: string) {
    return this.record(`deleteComment:${id}`)
  }

  async listActivity() {
    const denied = this.record('listActivity')
    return denied.ok ? ok(this.activity) : denied
  }
}

/** Gateway de IA em memória: devolve os itens configurados (ou a falha) e guarda o que lhe foi pedido. */
export class InMemoryCardImportGateway implements CardImportGateway {
  items: unknown[] = []
  fail = false
  readonly calls: { text: string; context: ImportContext }[] = []

  async suggest(text: string, context: ImportContext): Promise<Result<unknown[]>> {
    this.calls.push({ text, context })
    return this.fail
      ? err(appError('http-422', 'A IA devolveu uma resposta que não consegui ler.'))
      : ok(this.items)
  }
}

/** Monta os serviços sobre repositórios em memória, devolvendo também os repositórios para inspeção. */
export function createFakeBoards(data: BoardData = boardData(), people: Person[] = []) {
  const boards = new InMemoryBoardRepository(data, people)
  const cards = new InMemoryCardRepository()
  const importer = new InMemoryCardImportGateway()
  const services: BoardsServices = {
    boards: createBoardUseCases({ boards }),
    cards: createCardUseCases({ cards }),
    cardImport: createCardImportUseCases({ gateway: importer, cards }),
  }
  return { services, boards, cards, importer }
}
