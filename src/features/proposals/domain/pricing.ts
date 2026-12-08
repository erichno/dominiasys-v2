import type { BusinessLine, ProposalItem } from './proposal'

export interface ProposalTotals {
  /** Itens de valor único + itens por hora (estimativa): o que se paga no início/entrega. */
  readonly upfrontCents: number
  /** Itens mensais: o que se paga todo mês. */
  readonly monthlyCents: number
  /** Desconto efetivamente aplicado (nunca passa do valor inicial). */
  readonly discountCents: number
  /** Investimento inicial já com o desconto. */
  readonly totalCents: number
}

export const itemTotalCents = (item: ProposalItem): number => Math.round(item.quantity * item.unitCents)

/** Itens fixos e planos alternativos, cada um com a posição que tem na proposta. */
export function splitPlans(items: readonly ProposalItem[]): {
  fixed: { item: ProposalItem; index: number }[]
  plans: { item: ProposalItem; index: number }[]
} {
  const entries = items.map((item, index) => ({ item, index }))
  return {
    fixed: entries.filter((entry) => !entry.item.alternative),
    plans: entries.filter((entry) => entry.item.alternative),
  }
}

/**
 * Totais da proposta. Planos alternativos só entram na soma quando um deles foi escolhido (`chosenPosition`);
 * antes disso a proposta soma só os itens fixos.
 */
export function proposalTotals(
  items: readonly ProposalItem[],
  discountCents: number,
  chosenPosition: number | null = null,
): ProposalTotals {
  let upfront = 0
  let monthly = 0
  for (const [index, item] of items.entries()) {
    if (item.alternative && index !== chosenPosition) continue
    if (item.billing === 'mensal') monthly += itemTotalCents(item)
    else upfront += itemTotalCents(item)
  }
  const discount = Math.min(Math.max(discountCents, 0), upfront)
  return {
    upfrontCents: upfront,
    monthlyCents: monthly,
    discountCents: discount,
    totalCents: upfront - discount,
  }
}

/** Itens agrupados por linha de negócio, na ordem em que aparecem pela primeira vez. */
export function groupByLine(items: readonly ProposalItem[]): { line: BusinessLine; items: ProposalItem[] }[] {
  const groups = new Map<BusinessLine, ProposalItem[]>()
  for (const item of items) groups.set(item.line, [...(groups.get(item.line) ?? []), item])
  return [...groups.entries()].map(([line, list]) => ({ line, items: list }))
}
