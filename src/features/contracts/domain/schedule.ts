/**
 * Marcos (etapas com entrega) e plano de pagamento do contrato. Quem gera o contrato os informa; viram as
 * variáveis `{{marcos_*}}` e `{{pagamento_*}}` do modelo.
 */
import { addMonths, formatCents, formatIsoDate } from '@/shared/kernel/money'
import { countInWords } from '@/shared/kernel/words'

export interface Milestone {
  /** Nome curto ("Fundação da plataforma"); o "M1 – " é posto na hora de escrever. */
  readonly name: string
  /** O que se faz na etapa. */
  readonly description: string
  /** O que se entrega e vai ao aceite. */
  readonly delivery: string
}

export const EMPTY_MILESTONE: Milestone = { name: '', description: '', delivery: '' }

/** Parcelas mensais iguais, a partir de um primeiro vencimento. */
export interface PaymentPlan {
  readonly installments: number
  /** "YYYY-MM-DD". */
  readonly firstDueOn: string
}

export interface Installment {
  readonly number: number
  readonly dueOn: string
  readonly cents: number
}

/** Divide o total em parcelas mensais; o que sobra de centavos vai na última (as outras ficam iguais). */
export function installmentSchedule(totalCents: number, plan: PaymentPlan): Installment[] {
  if (plan.installments < 1 || totalCents <= 0) return []
  const base = Math.floor(totalCents / plan.installments)
  const remainder = totalCents - base * plan.installments
  return Array.from({ length: plan.installments }, (_, index) => ({
    number: index + 1,
    dueOn: addMonths(plan.firstDueOn, index),
    cents: index === plan.installments - 1 ? base + remainder : base,
  }))
}

/** "- 1ª parcela: 20/11/2026, R$ 4.980,00." — uma linha por parcela. */
export const installmentLines = (schedule: readonly Installment[]): string =>
  schedule
    .map((i) => `- ${i.number}ª parcela: ${formatIsoDate(i.dueOn)}, ${formatCents(i.cents)}.`)
    .join('\n')

/** Valor de cada parcela; se a última difere (sobra de centavos), diz quanto ela é. */
export function installmentValueText(schedule: readonly Installment[]): string {
  const first = schedule[0]
  const last = schedule[schedule.length - 1]
  if (!first || !last) return ''
  return first.cents === last.cents
    ? formatCents(first.cents)
    : `${formatCents(first.cents)} (a última parcela é de ${formatCents(last.cents)})`
}

const label = (index: number, milestone: Milestone) => `M${index + 1} – ${milestone.name.trim()}`

/** "- **M1 – Fundação:** descrição" por marco. */
export const milestoneSummary = (milestones: readonly Milestone[]): string =>
  milestones.map((m, i) => `- **${label(i, m)}:** ${m.description.trim()}`.trimEnd()).join('\n')

/** Cada marco como parágrafo, seguido da entrega, separados por linha em branco. */
export const milestoneDetail = (milestones: readonly Milestone[]): string =>
  milestones
    .map((m, i) => {
      const head = `**${label(i, m)}:** ${m.description.trim()}`.trimEnd()
      return m.delivery.trim() === '' ? head : `${head}\n\n**Entrega:** ${m.delivery.trim()}`
    })
    .join('\n\n')

export const milestoneCount = (milestones: readonly Milestone[]): string =>
  milestones.length === 0 ? '' : countInWords(milestones.length)
