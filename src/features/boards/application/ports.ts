import type { AllBoardsData } from '../domain/all-cards'
import type { BoardData } from '../domain/board-data'
import type { Board, BoardDraft, BoardSummary } from '../domain/board'
import type { Card, CardChanges, CardType } from '../domain/card'
import type { CardActivity } from '../domain/activity'
import type { CardAttachment } from '../domain/attachment'
import type { ChecklistItem } from '../domain/checklist'
import type { BoardColumn, ColumnSeed } from '../domain/column'
import type { CardComment } from '../domain/comment'
import type { BoardLabel } from '../domain/label'
import type { ImportContext, NewImportedCard } from '../domain/import-cards'
import type { BoardMember, ShareCommand } from '../domain/sharing'
import type { Person } from '../domain/person'
import type { Result } from '@/shared/kernel/result'

/**
 * Portas de saída (arquitetura hexagonal): o que a aplicação PRECISA do mundo externo. A infraestrutura
 * (Supabase) as implementa; os testes usam implementações em memória (../testing/fakes.ts).
 */

export interface NewColumn {
  readonly title: string
  readonly color: string
  readonly position: number
}

export interface BoardRepository {
  listBoards(): Promise<Result<BoardSummary[]>>
  loadBoard(id: string): Promise<Result<BoardData>>
  /** Todos os quadros (não arquivados) que a pessoa enxerga, com colunas, rótulos e cards, para a visão geral. */
  loadAll(): Promise<Result<AllBoardsData>>
  /**
   * Quem pode ser responsável de um card (quem tem acesso aos quadros). Com o quadro, vêm também os convidados
   * dele — para mostrar o nome de quem comentou.
   */
  listPeople(boardId?: string): Promise<Result<Person[]>>
  /** O convidado abriu o quadro: o servidor registra a visita e avisa quem compartilhou. Sem efeito para a equipe. */
  recordVisit(boardId: string): Promise<Result<void>>
  /** Cria o quadro já com as colunas iniciais; devolve o id. */
  createBoard(draft: BoardDraft, columns: readonly ColumnSeed[]): Promise<Result<string>>
  updateBoard(id: string, draft: BoardDraft): Promise<Result<Board>>
  archiveBoard(id: string): Promise<Result<void>>
  createColumn(boardId: string, column: NewColumn): Promise<Result<BoardColumn>>
  updateColumn(
    id: string,
    changes: Partial<Pick<BoardColumn, 'title' | 'color' | 'isDone'>>,
  ): Promise<Result<void>>
  deleteColumn(id: string): Promise<Result<void>>
  createLabel(boardId: string, name: string, color: string): Promise<Result<BoardLabel>>
}

export interface NewCard {
  readonly boardId: string
  readonly columnId: string
  readonly title: string
  readonly type: CardType
  readonly parentId: string | null
  readonly position: number
}

export interface CardRepository {
  createCard(input: NewCard): Promise<Result<Card>>
  /** Cria vários cards (com responsáveis) de uma vez, tudo ou nada. Devolve os números criados. */
  createMany(boardId: string, cards: readonly NewImportedCard[]): Promise<Result<number[]>>
  updateCard(id: string, changes: CardChanges): Promise<Result<void>>
  deleteCard(id: string): Promise<Result<void>>
  setCardLabel(cardId: string, labelId: string, on: boolean): Promise<Result<void>>
  addAssignees(cardId: string, personIds: readonly string[]): Promise<Result<void>>
  removeAssignees(cardId: string, personIds: readonly string[]): Promise<Result<void>>

  listChecklist(cardId: string): Promise<Result<ChecklistItem[]>>
  addChecklistItem(cardId: string, title: string, position: number): Promise<Result<ChecklistItem>>
  setChecklistItemDone(id: string, done: boolean): Promise<Result<void>>
  deleteChecklistItem(id: string): Promise<Result<void>>

  listComments(cardId: string): Promise<Result<CardComment[]>>
  addComment(cardId: string, content: string): Promise<Result<CardComment>>
  deleteComment(id: string): Promise<Result<void>>

  listActivity(cardId: string): Promise<Result<CardActivity[]>>
}

/** Arquivos anexados aos cards: o conteúdo fica no armazenamento e os dados na tabela de anexos. */
export interface AttachmentRepository {
  list(cardId: string): Promise<Result<CardAttachment[]>>
  /** Envia o arquivo e registra o anexo; se o registro falhar, o arquivo enviado é desfeito. */
  upload(cardId: string, file: File): Promise<Result<CardAttachment>>
  remove(attachment: CardAttachment): Promise<Result<void>>
  /** Endereço temporário (assinado) para abrir o arquivo ou, com `download`, baixá-lo com o nome original. */
  link(attachment: CardAttachment, mode: 'open' | 'download'): Promise<Result<string>>
  /** Apaga só os arquivos (o card e os registros já se foram). Melhor esforço: nunca falha para quem chama. */
  discardFiles(attachments: readonly CardAttachment[]): Promise<void>
}

/** A IA (no servidor) lê uma lista de pendências e PROPÕE itens; quem confere e cria é a aplicação. */
export interface CardImportGateway {
  /** Itens como a IA os devolveu (ainda não conferidos contra o quadro). */
  suggest(text: string, context: ImportContext): Promise<Result<unknown[]>>
}

/** Compartilhar um quadro com alguém de fora da equipe (feito no servidor: criar login exige chave de serviço). */
export interface BoardSharingGateway {
  list(boardId: string): Promise<Result<BoardMember[]>>
  /** Devolve se o login foi criado agora e se foi por convite de e-mail. */
  add(boardId: string, command: ShareCommand): Promise<Result<{ created: boolean; invited: boolean }>>
  /** `blocked`: era o último quadro da pessoa e o login dela foi bloqueado. */
  remove(boardId: string, userId: string): Promise<Result<{ blocked: boolean }>>
  setPassword(boardId: string, userId: string, password: string): Promise<Result<void>>
  sendPasswordReset(boardId: string, userId: string): Promise<Result<void>>
}
