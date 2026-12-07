import type { BoardRepository, NewColumn } from '../application/ports'
import type { Board, BoardDraft, BoardSummary } from '../domain/board'
import type { AllBoardsData } from '../domain/all-cards'
import type { BoardData } from '../domain/board-data'
import type { BoardColumn, ColumnSeed } from '../domain/column'
import type { BoardLabel } from '../domain/label'
import type { Person } from '../domain/person'
import { fromQuery, fromWrite, readAll, toAppError } from '@/shared/infrastructure/postgrest'
import {
  BOARD_COLUMNS,
  CARD_COLUMNS,
  COLUMN_COLUMNS,
  LABEL_COLUMNS,
  toBoard,
  toCard,
  toColumn,
  toLabel,
  toPerson,
  type BoardRow,
  type CardRow,
  type ColumnRow,
  type LabelRow,
  type PersonRow,
} from './rows'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

const boardRow = (draft: BoardDraft) => ({
  title: draft.title,
  description: draft.description,
  board_type: draft.type,
  color: draft.color,
  access_link: draft.accessLink,
})

const groupBy = (
  rows: readonly { card_id: string; label_id?: string; user_id?: string }[],
  key: 'label_id' | 'user_id',
) => {
  const grouped: Record<string, string[]> = {}
  for (const row of rows) grouped[row.card_id] = [...(grouped[row.card_id] ?? []), row[key] as string]
  return grouped
}

/** card → quantos anexos tem. */
const countByCard = (rows: readonly { card_id: string }[]): Record<string, number> => {
  const counts: Record<string, number> = {}
  for (const row of rows) counts[row.card_id] = (counts[row.card_id] ?? 0) + 1
  return counts
}

export class SupabaseBoardRepository implements BoardRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async listBoards(): Promise<Result<BoardSummary[]>> {
    const boards = fromQuery(
      await this.client
        .from('boards')
        .select(BOARD_COLUMNS)
        .eq('is_archived', false)
        .order('created_at', { ascending: false })
        .returns<BoardRow[]>(),
    )
    if (!boards.ok) return boards
    const cards = await readAll<{ board_id: string; completed_at: string | null }>((from, to) =>
      this.client.from('cards').select('board_id, completed_at').order('id').range(from, to),
    )
    if (!cards.ok) return cards
    return ok(
      boards.value.map((row) => {
        const mine = cards.value.filter((card) => card.board_id === row.id)
        return {
          ...toBoard(row),
          cardCount: mine.length,
          doneCount: mine.filter((card) => card.completed_at).length,
        }
      }),
    )
  }

  async loadBoard(id: string): Promise<Result<BoardData>> {
    const client = this.client
    const [board, columns, labels, cards, cardLabels, cardAssignees, cardAttachments] = await Promise.all([
      client.from('boards').select(BOARD_COLUMNS).eq('id', id).maybeSingle<BoardRow>(),
      client
        .from('board_columns')
        .select(COLUMN_COLUMNS)
        .eq('board_id', id)
        .order('position')
        .returns<ColumnRow[]>(),
      client
        .from('board_labels')
        .select(LABEL_COLUMNS)
        .eq('board_id', id)
        .order('name')
        .returns<LabelRow[]>(),
      readAll<CardRow>((from, to) =>
        client
          .from('cards')
          .select(CARD_COLUMNS)
          .eq('board_id', id)
          .order('position')
          .order('id')
          .range(from, to),
      ),
      readAll<{ card_id: string; label_id: string }>((from, to) =>
        client
          .from('card_labels')
          .select('card_id, label_id, cards!inner(board_id)')
          .eq('cards.board_id', id)
          .order('card_id')
          .order('label_id')
          .range(from, to),
      ),
      readAll<{ card_id: string; user_id: string }>((from, to) =>
        client
          .from('card_assignees')
          .select('card_id, user_id, cards!inner(board_id)')
          .eq('cards.board_id', id)
          .order('card_id')
          .order('user_id')
          .range(from, to),
      ),
      readAll<{ id: string; card_id: string }>((from, to) =>
        client
          .from('card_attachments')
          .select('id, card_id, cards!inner(board_id)')
          .eq('cards.board_id', id)
          .order('id')
          .range(from, to),
      ),
    ])

    const boardRow = fromQuery(board)
    if (!boardRow.ok) return boardRow
    if (!boardRow.value) return err(appError('board-not-found', 'Quadro não encontrado.'))
    const columnRows = fromQuery(columns)
    if (!columnRows.ok) return columnRows
    const labelRows = fromQuery(labels)
    if (!labelRows.ok) return labelRows
    if (!cards.ok) return cards
    if (!cardLabels.ok) return cardLabels
    if (!cardAssignees.ok) return cardAssignees
    if (!cardAttachments.ok) return cardAttachments

    return ok({
      board: toBoard(boardRow.value),
      columns: columnRows.value.map(toColumn),
      labels: labelRows.value.map(toLabel),
      cards: cards.value.map(toCard),
      cardLabels: groupBy(cardLabels.value, 'label_id'),
      cardAssignees: groupBy(cardAssignees.value, 'user_id'),
      cardAttachments: countByCard(cardAttachments.value),
    })
  }

  async loadAll(): Promise<Result<AllBoardsData>> {
    const client = this.client
    const [boards, columns, labels, cards, cardLabels, cardAssignees, cardAttachments] = await Promise.all([
      client
        .from('boards')
        .select(BOARD_COLUMNS)
        .eq('is_archived', false)
        .order('created_at', { ascending: false })
        .returns<BoardRow[]>(),
      readAll<ColumnRow>((from, to) =>
        client.from('board_columns').select(COLUMN_COLUMNS).order('position').order('id').range(from, to),
      ),
      readAll<LabelRow>((from, to) =>
        client.from('board_labels').select(LABEL_COLUMNS).order('name').order('id').range(from, to),
      ),
      readAll<CardRow>((from, to) =>
        client.from('cards').select(CARD_COLUMNS).order('position').order('id').range(from, to),
      ),
      readAll<{ card_id: string; label_id: string }>((from, to) =>
        client
          .from('card_labels')
          .select('card_id, label_id')
          .order('card_id')
          .order('label_id')
          .range(from, to),
      ),
      readAll<{ card_id: string; user_id: string }>((from, to) =>
        client
          .from('card_assignees')
          .select('card_id, user_id')
          .order('card_id')
          .order('user_id')
          .range(from, to),
      ),
      readAll<{ id: string; card_id: string }>((from, to) =>
        client.from('card_attachments').select('id, card_id').order('id').range(from, to),
      ),
    ])
    const boardRows = fromQuery(boards)
    if (!boardRows.ok) return boardRows
    if (!columns.ok) return columns
    if (!labels.ok) return labels
    if (!cards.ok) return cards
    if (!cardLabels.ok) return cardLabels
    if (!cardAssignees.ok) return cardAssignees
    if (!cardAttachments.ok) return cardAttachments

    // Quadros arquivados ficam de fora com tudo o que é deles.
    const open = new Set(boardRows.value.map((row) => row.id))
    const keptCards = cards.value.filter((card) => open.has(card.board_id))
    const keptIds = new Set(keptCards.map((card) => card.id))
    return ok({
      boards: boardRows.value.map(toBoard),
      columns: columns.value.filter((row) => open.has(row.board_id)).map(toColumn),
      labels: labels.value.filter((row) => open.has(row.board_id)).map(toLabel),
      cards: keptCards.map(toCard),
      cardLabels: groupBy(
        cardLabels.value.filter((row) => keptIds.has(row.card_id)),
        'label_id',
      ),
      cardAssignees: groupBy(
        cardAssignees.value.filter((row) => keptIds.has(row.card_id)),
        'user_id',
      ),
      cardAttachments: countByCard(cardAttachments.value.filter((row) => keptIds.has(row.card_id))),
    })
  }

  async listPeople(boardId?: string): Promise<Result<Person[]>> {
    const { data, error } = boardId
      ? await this.client.rpc('board_people', { p_board: boardId })
      : await this.client.rpc('board_people')
    const people = fromQuery({ data: data as PersonRow[] | null, error })
    return people.ok ? ok(people.value.map(toPerson)) : people
  }

  async recordVisit(boardId: string): Promise<Result<void>> {
    const { error } = await this.client.rpc('board_visit', { p_board: boardId })
    return error ? err(toAppError(error)) : ok(undefined)
  }

  async createBoard(draft: BoardDraft, columns: readonly ColumnSeed[]): Promise<Result<string>> {
    const created = fromQuery(
      await this.client.from('boards').insert(boardRow(draft)).select('id').single<{ id: string }>(),
    )
    if (!created.ok) return created
    const boardId = created.value.id
    const seeded = fromWrite(
      await this.client
        .from('board_columns')
        .insert(
          columns.map((column, index) => ({
            board_id: boardId,
            title: column.title,
            color: column.color,
            is_done_column: column.isDone ?? false,
            position: (index + 1) * 1024,
          })),
        )
        .select('id'),
    )
    if (!seeded.ok) {
      // Sem as colunas o quadro seria inútil: desfaz a criação em vez de deixar um quadro vazio.
      await this.client.from('boards').delete().eq('id', boardId)
      return seeded
    }
    return ok(boardId)
  }

  async updateBoard(id: string, draft: BoardDraft): Promise<Result<Board>> {
    const updated = fromQuery(
      await this.client
        .from('boards')
        .update(boardRow(draft))
        .eq('id', id)
        .select(BOARD_COLUMNS)
        .maybeSingle<BoardRow>(),
    )
    if (!updated.ok) return updated
    return updated.value
      ? ok(toBoard(updated.value))
      : err(
          appError(
            'not-affected',
            'Não foi possível salvar: o quadro não existe mais ou você não tem permissão.',
          ),
        )
  }

  async archiveBoard(id: string) {
    return fromWrite(await this.client.from('boards').update({ is_archived: true }).eq('id', id).select('id'))
  }

  async createColumn(boardId: string, column: NewColumn): Promise<Result<BoardColumn>> {
    const created = fromQuery(
      await this.client
        .from('board_columns')
        .insert({ board_id: boardId, title: column.title, color: column.color, position: column.position })
        .select(COLUMN_COLUMNS)
        .single<ColumnRow>(),
    )
    return created.ok ? ok(toColumn(created.value)) : created
  }

  async updateColumn(id: string, changes: Partial<Pick<BoardColumn, 'title' | 'color' | 'isDone'>>) {
    const patch: Record<string, unknown> = {}
    if (changes.title !== undefined) patch.title = changes.title
    if (changes.color !== undefined) patch.color = changes.color
    if (changes.isDone !== undefined) patch.is_done_column = changes.isDone
    return fromWrite(await this.client.from('board_columns').update(patch).eq('id', id).select('id'))
  }

  async deleteColumn(id: string) {
    return fromWrite(await this.client.from('board_columns').delete().eq('id', id).select('id'))
  }

  async createLabel(boardId: string, name: string, color: string): Promise<Result<BoardLabel>> {
    const created = fromQuery(
      await this.client
        .from('board_labels')
        .insert({ board_id: boardId, name, color })
        .select(LABEL_COLUMNS)
        .single<LabelRow>(),
    )
    return created.ok ? ok(toLabel(created.value)) : created
  }
}
