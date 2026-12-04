import { cardsOfColumn } from './board-data'
import type { Card } from './card'
import { positionBetween } from './position'

/** Onde o card foi solto: sobre outro card ou sobre uma coluna (fim da coluna). */
export type DropTarget =
  { readonly kind: 'card'; readonly cardId: string } | { readonly kind: 'column'; readonly columnId: string }

export interface MovePlan {
  readonly cardId: string
  readonly columnId: string
  readonly position: number
}

/**
 * Calcula a nova coluna e posição de um card arrastado. Soltar sobre um card segue a ordem natural da lista:
 * subindo, o card entra ANTES do alvo; descendo (na mesma coluna), entra DEPOIS dele. Devolve null quando o
 * card ficaria onde já está.
 */
export function planMove(cards: readonly Card[], draggedId: string, target: DropTarget): MovePlan | null {
  const dragged = cards.find((card) => card.id === draggedId)
  if (!dragged) return null

  const overCard = target.kind === 'card' ? cards.find((card) => card.id === target.cardId) : undefined
  if (target.kind === 'card' && (!overCard || overCard.id === draggedId)) return null
  const columnId = target.kind === 'column' ? target.columnId : (overCard as Card).columnId

  const siblings = cardsOfColumn(cards, columnId).filter((card) => card.id !== draggedId)
  let before: Card | undefined
  let after: Card | undefined
  if (overCard) {
    const overIndex = siblings.findIndex((card) => card.id === overCard.id)
    const movingDown =
      columnId === dragged.columnId &&
      cardsOfColumn(cards, columnId).findIndex((card) => card.id === draggedId) <
        cardsOfColumn(cards, columnId).findIndex((card) => card.id === overCard.id)
    const anchor = movingDown ? overIndex + 1 : overIndex
    before = siblings[anchor - 1]
    after = siblings[anchor]
  } else {
    before = siblings[siblings.length - 1]
  }

  const position = positionBetween(before?.position ?? null, after?.position ?? null)
  if (columnId === dragged.columnId && position === dragged.position) return null
  return { cardId: draggedId, columnId, position }
}
