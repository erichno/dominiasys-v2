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

export function proposalTotals(items: readonly ProposalItem[], discountCents: number): ProposalTotals {
  let upfront = 0
  let monthly = 0
  for (const item of items) {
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
