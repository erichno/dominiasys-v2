import { BOARD_TYPES, type Board, type BoardType } from '../domain/board'
import {
  CARD_TYPES,
  PRIORITIES,
  type Card,
  type CardChanges,
  type CardPriority,
  type CardType,
} from '../domain/card'
import type { CardActivity } from '../domain/activity'
import type { ChecklistItem } from '../domain/checklist'
import type { BoardColumn } from '../domain/column'
import type { CardComment } from '../domain/comment'
import type { BoardLabel } from '../domain/label'
import type { Person } from '../domain/person'

// Linhas como o banco as devolve (snake_case) e a conversão para o modelo do domínio.

export interface BoardRow {
  id: string
  title: string
  description: string
  board_type: string
  color: string
  access_link: string | null
  is_archived: boolean
  created_at: string
}

export interface ColumnRow {
  id: string
  board_id: string
  title: string
  color: string
  position: number
  is_done_column: boolean
}

export interface LabelRow {
  id: string
  board_id: string
  name: string
  color: string
}

export interface CardRow {
  id: string
  board_id: string
  column_id: string
  card_number: number
  title: string
  description: string
  card_type: string
  priority: string
  due_date: string | null
  position: number
  completed_at: string | null
  parent_card_id: string | null
}

export interface ChecklistRow {
  id: string
  card_id: string
  title: string
  is_completed: boolean
  position: number
}

export interface CommentRow {
  id: string
  card_id: string
  user_id: string | null
  content: string
  created_at: string
}

export interface ActivityRow {
  id: string
  card_id: string
  user_id: string | null
  action: string
  old_value: string | null
  new_value: string | null
  created_at: string
}

export interface PersonRow {
  id: string
  full_name: string | null
  role: string
}

const oneOf = <T extends string>(allowed: readonly T[], value: string, fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback

export const BOARD_COLUMNS = 'id, title, description, board_type, color, access_link, is_archived, created_at'
export const COLUMN_COLUMNS = 'id, board_id, title, color, position, is_done_column'
export const LABEL_COLUMNS = 'id, board_id, name, color'
export const CARD_COLUMNS =
  'id, board_id, column_id, card_number, title, description, card_type, priority, due_date, position, completed_at, parent_card_id'

export const toBoard = (row: BoardRow): Board => ({
  id: row.id,
  title: row.title,
  description: row.description,
  type: oneOf<BoardType>(BOARD_TYPES, row.board_type, 'kanban'),
  color: row.color,
  accessLink: row.access_link,
  archived: row.is_archived,
  createdAt: row.created_at,
})

export const toColumn = (row: ColumnRow): BoardColumn => ({
  id: row.id,
  boardId: row.board_id,
  title: row.title,
  color: row.color,
  position: Number(row.position),
  isDone: row.is_done_column,
})

export const toLabel = (row: LabelRow): BoardLabel => ({
  id: row.id,
  boardId: row.board_id,
  name: row.name,
  color: row.color,
})

export const toCard = (row: CardRow): Card => ({
  id: row.id,
  boardId: row.board_id,
  columnId: row.column_id,
  number: row.card_number,
  title: row.title,
  description: row.description,
  type: oneOf<CardType>(CARD_TYPES, row.card_type, 'tarefa'),
  priority: oneOf<CardPriority>(PRIORITIES, row.priority, 'medium'),
  dueDate: row.due_date,
  position: Number(row.position),
  completedAt: row.completed_at,
  parentId: row.parent_card_id,
})

export const toChecklistItem = (row: ChecklistRow): ChecklistItem => ({
  id: row.id,
  cardId: row.card_id,
  title: row.title,
  done: row.is_completed,
  position: Number(row.position),
})

export const toComment = (row: CommentRow): CardComment => ({
  id: row.id,
  cardId: row.card_id,
  authorId: row.user_id,
  content: row.content,
  createdAt: row.created_at,
})

export const toActivity = (row: ActivityRow): CardActivity => ({
  id: row.id,
  cardId: row.card_id,
  actorId: row.user_id,
  action: row.action,
  oldValue: row.old_value,
  newValue: row.new_value,
  createdAt: row.created_at,
})

export const toPerson = (row: PersonRow): Person => ({ id: row.id, fullName: row.full_name, role: row.role })

/** Alterações do domínio → colunas do banco (só o que foi informado). */
export function toCardPatch(changes: CardChanges): Record<string, unknown> {
  const patch: Record<string, unknown> = {}
  if (changes.title !== undefined) patch.title = changes.title
  if (changes.description !== undefined) patch.description = changes.description
  if (changes.type !== undefined) patch.card_type = changes.type
  if (changes.priority !== undefined) patch.priority = changes.priority
  if (changes.dueDate !== undefined) patch.due_date = changes.dueDate
  if (changes.columnId !== undefined) patch.column_id = changes.columnId
  if (changes.position !== undefined) patch.position = changes.position
  if (changes.parentId !== undefined) patch.parent_card_id = changes.parentId
  return patch
}
