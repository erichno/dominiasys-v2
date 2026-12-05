import type { CardImportGateway, CardRepository } from './ports'
import {
  checkImportText,
  parseListLocal,
  resolveAiItems,
  toNewCards,
  type ImportContext,
  type ImportDraft,
} from '../domain/import-cards'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export interface CardImportUseCases {
  /** A IA separa a lista; o resultado é uma proposta para revisar, nada é criado. */
  splitWithAi(text: string, context: ImportContext): Promise<Result<ImportDraft[]>>
  /** Separação por regras simples, sem IA (também serve quando a IA falha). */
  splitLocal(text: string, context: ImportContext): Result<ImportDraft[]>
  /** Cria os cards revisados, todos ou nenhum. Devolve quantos foram criados. */
  create(boardId: string, drafts: readonly ImportDraft[]): Promise<Result<number>>
}

const NOTHING_FOUND = (who: string) =>
  appError(
    'import-nothing',
    `${who} não encontrou pendências nesse texto. Confira o texto${who === 'A IA' ? ' ou use “Separar sem IA”' : ': escreva uma pendência por linha'}.`,
  )

export function createCardImportUseCases(deps: {
  gateway: CardImportGateway
  cards: CardRepository
}): CardImportUseCases {
  return {
    async splitWithAi(raw, context) {
      const text = checkImportText(raw)
      if (!text.ok) return text
      const items = await deps.gateway.suggest(text.value, context)
      if (!items.ok) return items
      const drafts = resolveAiItems(items.value, context)
      return drafts.length > 0 ? ok(drafts) : err(NOTHING_FOUND('A IA'))
    },

    splitLocal(raw, context) {
      const text = checkImportText(raw)
      if (!text.ok) return text
      const drafts = parseListLocal(text.value, context)
      return drafts.length > 0 ? ok(drafts) : err(NOTHING_FOUND('A separação'))
    },

    async create(boardId, drafts) {
      const cards = toNewCards(drafts)
      if (!cards.ok) return cards
      const created = await deps.cards.createMany(boardId, cards.value)
      return created.ok ? ok(created.value.length) : created
    },
  }
}
