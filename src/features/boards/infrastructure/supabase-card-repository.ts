import type { CardRepository, NewCard } from '../application/ports'
import type { CardActivity } from '../domain/activity'
import type { Card, CardChanges } from '../domain/card'
import type { NewImportedCard } from '../domain/import-cards'
import type { ChecklistItem } from '../domain/checklist'
import type { CardComment } from '../domain/comment'
import { fromQuery, fromWrite } from '@/shared/infrastructure/postgrest'
import {
  CARD_COLUMNS,
  toActivity,
  toCard,
  toCardPatch,
  toChecklistItem,
  toComment,
  type ActivityRow,
  type CardRow,
  type ChecklistRow,
  type CommentRow,
} from './rows'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { ok, type Result } from '@/shared/kernel/result'

const CHECKLIST_COLUMNS = 'id, card_id, title, is_completed, position'
const COMMENT_COLUMNS = 'id, card_id, user_id, content, created_at'
const ACTIVITY_COLUMNS = 'id, card_id, user_id, action, old_value, new_value, created_at'

/** Converte o resultado de uma consulta de lista pelo mapeador da linha. */
const mapped = <Row, Out>(result: Result<Row[]>, map: (row: Row) => Out): Result<Out[]> =>
  result.ok ? ok(result.value.map(map)) : result

export class SupabaseCardRepository implements CardRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async createCard(input: NewCard): Promise<Result<Card>> {
    const created = fromQuery(
      await this.client
        .from('cards')
        .insert({
          board_id: input.boardId,
          column_id: input.columnId,
          title: input.title,
          card_type: input.type,
          parent_card_id: input.parentId,
          position: input.position,
        })
        .select(CARD_COLUMNS)
        .single<CardRow>(),
    )
    return created.ok ? ok(toCard(created.value)) : created
  }

  /** Uma chamada ao banco (`create_cards_bulk`), numa transação: ou entram todos os cards ou nenhum. */
  async createMany(boardId: string, cards: readonly NewImportedCard[]): Promise<Result<number[]>> {
    const created = fromQuery(
      await this.client.rpc('create_cards_bulk', {
        p_board: boardId,
        p_items: cards.map((card) => ({
          column_id: card.columnId,
          title: card.title,
          description: card.description,
          priority: card.priority,
          due_date: card.dueDate,
          assignee_ids: card.assigneeIds,
        })),
      }),
    )
    return created.ok
      ? ok((created.value as { card_number: number }[]).map((row) => row.card_number))
      : created
  }

  async updateCard(id: string, changes: CardChanges) {
    return fromWrite(await this.client.from('cards').update(toCardPatch(changes)).eq('id', id).select('id'))
  }

  async deleteCard(id: string) {
    return fromWrite(await this.client.from('cards').delete().eq('id', id).select('id'))
  }

  async setCardLabel(cardId: string, labelId: string, on: boolean) {
    const table = this.client.from('card_labels')
    return on
      ? fromWrite(await table.insert({ card_id: cardId, label_id: labelId }).select('card_id'))
      : fromWrite(await table.delete().eq('card_id', cardId).eq('label_id', labelId).select('card_id'))
  }

  async addAssignees(cardId: string, personIds: readonly string[]) {
    return fromWrite(
      await this.client
        .from('card_assignees')
        .insert(personIds.map((userId) => ({ card_id: cardId, user_id: userId })))
        .select('card_id'),
    )
  }

  async removeAssignees(cardId: string, personIds: readonly string[]) {
    return fromWrite(
      await this.client
        .from('card_assignees')
        .delete()
        .eq('card_id', cardId)
        .in('user_id', [...personIds])
        .select('card_id'),
    )
  }

  async listChecklist(cardId: string) {
    return mapped(
      fromQuery(
        await this.client
          .from('card_checklist_items')
          .select(CHECKLIST_COLUMNS)
          .eq('card_id', cardId)
          .order('position')
          .returns<ChecklistRow[]>(),
      ),
      toChecklistItem,
    )
  }

  async addChecklistItem(cardId: string, title: string, position: number): Promise<Result<ChecklistItem>> {
    const created = fromQuery(
      await this.client
        .from('card_checklist_items')
        .insert({ card_id: cardId, title, position })
        .select(CHECKLIST_COLUMNS)
        .single<ChecklistRow>(),
    )
    return created.ok ? ok(toChecklistItem(created.value)) : created
  }

  async setChecklistItemDone(id: string, done: boolean) {
    return fromWrite(
      await this.client.from('card_checklist_items').update({ is_completed: done }).eq('id', id).select('id'),
    )
  }

  async deleteChecklistItem(id: string) {
    return fromWrite(await this.client.from('card_checklist_items').delete().eq('id', id).select('id'))
  }

  async listComments(cardId: string): Promise<Result<CardComment[]>> {
    return mapped(
      fromQuery(
        await this.client
          .from('card_comments')
          .select(COMMENT_COLUMNS)
          .eq('card_id', cardId)
          .order('created_at')
          .returns<CommentRow[]>(),
      ),
      toComment,
    )
  }

  async addComment(cardId: string, content: string): Promise<Result<CardComment>> {
    const created = fromQuery(
      await this.client
        .from('card_comments')
        .insert({ card_id: cardId, content })
        .select(COMMENT_COLUMNS)
        .single<CommentRow>(),
    )
    return created.ok ? ok(toComment(created.value)) : created
  }

  async deleteComment(id: string) {
    return fromWrite(await this.client.from('card_comments').delete().eq('id', id).select('id'))
  }

  async listActivity(cardId: string): Promise<Result<CardActivity[]>> {
    return mapped(
      fromQuery(
        await this.client
          .from('card_activity_log')
          .select(ACTIVITY_COLUMNS)
          .eq('card_id', cardId)
          .order('created_at', { ascending: false })
          .returns<ActivityRow[]>(),
      ),
      toActivity,
    )
  }
}
