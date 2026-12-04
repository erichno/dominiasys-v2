export type CardType = 'tarefa' | 'bug' | 'melhoria' | 'historia'
export const CARD_TYPES: readonly CardType[] = ['tarefa', 'bug', 'melhoria', 'historia']
export const CARD_TYPE_LABELS: Readonly<Record<CardType, string>> = {
  tarefa: 'Tarefa',
  bug: 'Bug',
  melhoria: 'Melhoria',
  historia: 'História',
}

export type CardPriority = 'low' | 'medium' | 'high' | 'urgent'
export const PRIORITIES: readonly CardPriority[] = ['low', 'medium', 'high', 'urgent']
export const PRIORITY_LABELS: Readonly<Record<CardPriority, string>> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
  urgent: 'Urgente',
}

export interface Card {
  readonly id: string
  readonly boardId: string
  readonly columnId: string
  /** Número sequencial dentro do quadro (#12). */
  readonly number: number
  readonly title: string
  readonly description: string
  readonly type: CardType
  readonly priority: CardPriority
  /** AAAA-MM-DD (data pura, sem hora nem fuso). */
  readonly dueDate: string | null
  readonly position: number
  readonly completedAt: string | null
  readonly parentId: string | null
}

/** Alterações que a pessoa pode fazer num card. */
export type CardChanges = Partial<
  Pick<Card, 'title' | 'description' | 'type' | 'priority' | 'dueDate' | 'columnId' | 'position' | 'parentId'>
>

/**
 * Hoje no formato AAAA-MM-DD, no fuso do navegador. Datas puras são comparadas como TEXTO: passar por
 * `new Date("2026-12-01")` vira meia-noite UTC e, no fuso do Brasil, mostraria o dia anterior.
 */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Atrasado: tem prazo anterior a hoje e ainda não foi concluído. */
export const isOverdue = (card: Pick<Card, 'dueDate' | 'completedAt'>, today: string): boolean =>
  card.completedAt === null && card.dueDate !== null && card.dueDate < today

/** "2026-12-01" → "01/12/2026"; com `short`, "01/12". */
export function formatIsoDate(iso: string, short = false): string {
  const [year, month, day] = iso.split('-')
  return short ? `${day}/${month}` : `${day}/${month}/${year}`
}

/** Só uma história tem cards filhos, e uma história não é filha de outra (2 níveis). */
export const canHaveChildren = (card: Pick<Card, 'type' | 'parentId'>): boolean =>
  card.type === 'historia' && card.parentId === null

/** Pais possíveis para um card: histórias do quadro, sem ele mesmo; uma história nunca é filha. */
export function parentCandidates(card: Pick<Card, 'id' | 'type'>, cards: readonly Card[]): Card[] {
  if (card.type === 'historia') return []
  return cards.filter((other) => other.id !== card.id && canHaveChildren(other))
}
