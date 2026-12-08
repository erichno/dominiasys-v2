import { CARD_TYPE_LABELS, formatIsoDate, PRIORITY_LABELS } from './card'
import type { CardPriority, CardType } from './card'

/** Linha do histórico do card (gravada pelo banco a cada mudança relevante). */
export interface CardActivity {
  readonly id: string
  readonly cardId: string
  readonly actorId: string | null
  readonly action: string
  readonly oldValue: string | null
  readonly newValue: string | null
  readonly createdAt: string
}

const priorityName = (value: string | null) => PRIORITY_LABELS[value as CardPriority] ?? value ?? '—'
const typeName = (value: string | null) => CARD_TYPE_LABELS[value as CardType] ?? value ?? '—'

/** Frase do histórico, sem o nome de quem fez ("moveu o card de “A fazer” para “Concluído”"). */
export function describeActivity(activity: CardActivity): string {
  const { action, oldValue, newValue } = activity
  switch (action) {
    case 'created':
      return 'criou o card'
    case 'moved':
      return `moveu o card de “${oldValue ?? '—'}” para “${newValue ?? '—'}”`
    case 'priority_changed':
      return `mudou a prioridade de ${priorityName(oldValue)} para ${priorityName(newValue)}`
    case 'type_changed':
      return `mudou o tipo de ${typeName(oldValue)} para ${typeName(newValue)}`
    case 'due_date_changed':
      if (!newValue) return 'removeu o prazo'
      return oldValue
        ? `mudou o prazo de ${formatIsoDate(oldValue)} para ${formatIsoDate(newValue)}`
        : `definiu o prazo para ${formatIsoDate(newValue)}`
    case 'assignee_added':
      return `atribuiu o card a ${newValue ?? 'alguém'}`
    case 'assignee_removed':
      return `tirou ${newValue ?? 'alguém'} dos responsáveis`
    case 'attachment_added':
      return `anexou “${newValue ?? 'um arquivo'}”`
    case 'attachment_removed':
      return `removeu o anexo “${newValue ?? 'um arquivo'}”`
    default:
      return action
  }
}
