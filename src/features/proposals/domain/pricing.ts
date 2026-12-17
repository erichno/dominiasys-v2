import type { Billing, BusinessLine, ProposalItem, ProposalStep } from './proposal'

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

export const stepTotalCents = (step: ProposalStep): number => Math.round(step.quantity * step.unitCents)

/** Quanto do item se paga de uma vez (único + por hora) e quanto todo mês. */
export interface Investment {
  readonly upfrontCents: number
  readonly monthlyCents: number
}

const bucket = (billing: Billing, cents: number): Investment =>
  billing === 'mensal' ? { upfrontCents: 0, monthlyCents: cents } : { upfrontCents: cents, monthlyCents: 0 }

/** Valor do item dividido entre inicial e mensal. Com etapas, é a soma delas. */
export function itemInvestment(item: ProposalItem): Investment {
  if (item.steps.length === 0) return bucket(item.billing, Math.round(item.quantity * item.unitCents))
  let upfront = 0
  let monthly = 0
  for (const step of item.steps) {
    const part = bucket(step.billing, stepTotalCents(step))
    upfront += part.upfrontCents
    monthly += part.monthlyCents
  }
  return { upfrontCents: upfront, monthlyCents: monthly }
}

/** Valor do item somando inicial e mensal (sem dizer quando se paga). */
export const itemTotalCents = (item: ProposalItem): number => {
  const { upfrontCents, monthlyCents } = itemInvestment(item)
  return upfrontCents + monthlyCents
}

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
    const investment = itemInvestment(item)
    upfront += investment.upfrontCents
    monthly += investment.monthlyCents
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
