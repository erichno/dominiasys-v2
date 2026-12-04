import { canHaveChildren, type Card, type CardChanges } from './card'
import { parseCardDescription, parseCardTitle } from './validation'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** O pai informado é uma história (de 1º nível) do mesmo quadro e não é o próprio card? */
export function checkParent(
  card: Pick<Card, 'id' | 'type' | 'boardId'>,
  parentId: string | null,
  cards: readonly Card[],
): Result<void> {
  if (parentId === null) return ok(undefined)
  if (parentId === card.id) return err(appError('parent-self', 'Um card não pode ser pai de si mesmo.'))
  if (card.type === 'historia')
    return err(appError('parent-nested', 'Uma história não pode ser filha de outra história.'))
  const parent = cards.find((other) => other.id === parentId)
  if (!parent || parent.boardId !== card.boardId)
    return err(appError('parent-missing', 'O card pai precisa ser do mesmo quadro.'))
  if (!canHaveChildren(parent))
    return err(appError('parent-invalid', 'Só um card do tipo história pode ter cards filhos.'))
  return ok(undefined)
}

/**
 * Valida e normaliza as alterações de um card (título/descrição aparados, regras de hierarquia). Devolve as
 * alterações prontas para gravar. O banco aplica as mesmas regras; aqui elas viram mensagem clara antes da ida.
 */
export function validateCardChanges(
  card: Card,
  changes: CardChanges,
  cards: readonly Card[],
): Result<CardChanges> {
  const next: { -readonly [K in keyof CardChanges]: CardChanges[K] } = { ...changes }

  if (changes.title !== undefined) {
    const title = parseCardTitle(changes.title)
    if (!title.ok) return title
    next.title = title.value
  }
  if (changes.description !== undefined) {
    const description = parseCardDescription(changes.description)
    if (!description.ok) return description
    next.description = description.value
  }

  const type = changes.type ?? card.type
  const parentId = changes.parentId === undefined ? card.parentId : changes.parentId
  if (type === 'historia' && parentId !== null) {
    return err(appError('parent-nested', 'Uma história não pode ser filha de outra história.'))
  }
  if (changes.type !== undefined && card.type === 'historia' && type !== 'historia') {
    if (cards.some((other) => other.parentId === card.id)) {
      return err(
        appError(
          'story-has-children',
          'Esta história ainda tem cards filhos; desvincule-os antes de mudar o tipo.',
        ),
      )
    }
  }
  if (changes.parentId !== undefined) {
    const parent = checkParent({ ...card, type }, changes.parentId, cards)
    if (!parent.ok) return parent
  }
  return ok(next)
}

/** Diferença entre duas listas de ids: quem entrou e quem saiu. */
export function diffIds(next: readonly string[], current: readonly string[]) {
  return {
    added: next.filter((id) => !current.includes(id)),
    removed: current.filter((id) => !next.includes(id)),
  }
}
