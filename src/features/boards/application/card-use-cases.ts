import type { AttachmentRepository, CardRepository } from './ports'
import type { CardActivity } from '../domain/activity'
import { diffIds, validateCardChanges, checkParent } from '../domain/card-rules'
import type { Card, CardChanges, CardType } from '../domain/card'
import type { ChecklistItem } from '../domain/checklist'
import type { CardComment } from '../domain/comment'
import type { MovePlan } from '../domain/drag'
import { positionAtEnd } from '../domain/position'
import { parseCardTitle, parseChecklistTitle, parseComment } from '../domain/validation'
import { ok, type Result } from '@/shared/kernel/result'

export interface NewCardCommand {
  boardId: string
  columnId: string
  title: string
  type?: CardType
  /** Só histórias do mesmo quadro (ver checkParent). */
  parentId?: string | null
}

export interface CardUseCases {
  /** `boardCards` são os cards já carregados do quadro (posição no fim da coluna e regra do pai). */
  create(command: NewCardCommand, boardCards: readonly Card[]): Promise<Result<Card>>
  /** Devolve as alterações normalizadas (título aparado etc.), prontas para refletir na tela. */
  change(card: Card, changes: CardChanges, boardCards: readonly Card[]): Promise<Result<CardChanges>>
  move(plan: MovePlan): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
  setLabel(cardId: string, labelId: string, on: boolean): Promise<Result<void>>
  setAssignees(cardId: string, next: readonly string[], current: readonly string[]): Promise<Result<void>>

  checklist(cardId: string): Promise<Result<ChecklistItem[]>>
  addChecklistItem(
    cardId: string,
    title: string,
    items: readonly ChecklistItem[],
  ): Promise<Result<ChecklistItem>>
  setChecklistItemDone(id: string, done: boolean): Promise<Result<void>>
  removeChecklistItem(id: string): Promise<Result<void>>

  comments(cardId: string): Promise<Result<CardComment[]>>
  addComment(cardId: string, content: string): Promise<Result<CardComment>>
  removeComment(id: string): Promise<Result<void>>

  activity(cardId: string): Promise<Result<CardActivity[]>>
}

export function createCardUseCases(deps: {
  cards: CardRepository
  attachments: AttachmentRepository
}): CardUseCases {
  const { cards, attachments } = deps
  return {
    async create(command, boardCards) {
      const title = parseCardTitle(command.title)
      if (!title.ok) return title
      const type = command.type ?? 'tarefa'
      const parentId = command.parentId ?? null
      const parent = checkParent({ id: '', type, boardId: command.boardId }, parentId, boardCards)
      if (!parent.ok) return parent
      const column = boardCards.filter((card) => card.columnId === command.columnId)
      return cards.createCard({
        boardId: command.boardId,
        columnId: command.columnId,
        title: title.value,
        type,
        parentId,
        position: positionAtEnd(column),
      })
    },

    async change(card, changes, boardCards) {
      const valid = validateCardChanges(card, changes, boardCards)
      if (!valid.ok) return valid
      if (Object.keys(valid.value).length === 0) return valid
      const saved = await cards.updateCard(card.id, valid.value)
      return saved.ok ? valid : saved
    },

    move: (plan) => cards.updateCard(plan.cardId, { columnId: plan.columnId, position: plan.position }),
    /** Os anexos vão junto com o card (em cascata no banco); os arquivos só saem depois de o card ter sido apagado. */
    async remove(id) {
      const files = await attachments.list(id)
      const removed = await cards.deleteCard(id)
      if (removed.ok && files.ok) await attachments.discardFiles(files.value)
      return removed
    },
    setLabel: (cardId, labelId, on) => cards.setCardLabel(cardId, labelId, on),

    async setAssignees(cardId, next, current) {
      const { added, removed } = diffIds(next, current)
      if (removed.length > 0) {
        const result = await cards.removeAssignees(cardId, removed)
        if (!result.ok) return result
      }
      return added.length > 0 ? cards.addAssignees(cardId, added) : ok(undefined)
    },

    checklist: (cardId) => cards.listChecklist(cardId),

    async addChecklistItem(cardId, title, items) {
      const parsed = parseChecklistTitle(title)
      if (!parsed.ok) return parsed
      return cards.addChecklistItem(cardId, parsed.value, positionAtEnd(items))
    },

    setChecklistItemDone: (id, done) => cards.setChecklistItemDone(id, done),
    removeChecklistItem: (id) => cards.deleteChecklistItem(id),

    comments: (cardId) => cards.listComments(cardId),

    async addComment(cardId, content) {
      const parsed = parseComment(content)
      if (!parsed.ok) return parsed
      return cards.addComment(cardId, parsed.value)
    },

    removeComment: (id) => cards.deleteComment(id),
    activity: (cardId) => cards.listActivity(cardId),
  }
}
