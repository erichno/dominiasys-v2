import { itemInvestment } from '../domain/pricing'
import type { Billing, ProposalItem } from '../domain/proposal'
import { formatCents } from '@/shared/kernel/money'

/** Sufixo do valor conforme a cobrança: "R$ 900,00/mês". */
export const BILLING_SUFFIX: Record<Billing, string> = { unico: '', mensal: '/mês', hora: '/hora' }

/**
 * Valor do item em texto. Item simples mostra a cobrança dele; item com etapas soma o que se paga de uma vez e
 * o que é mensal ("R$ 10.000,00 + R$ 2.000,00/mês").
 */
export function investmentLabel(item: ProposalItem): string {
  const { upfrontCents, monthlyCents } = itemInvestment(item)
  if (item.steps.length === 0) {
    return `${formatCents(upfrontCents + monthlyCents)}${BILLING_SUFFIX[item.billing]}`
  }
  const parts: string[] = []
  if (upfrontCents > 0) parts.push(formatCents(upfrontCents))
  if (monthlyCents > 0) parts.push(`${formatCents(monthlyCents)}/mês`)
  return parts.length > 0 ? parts.join(' + ') : formatCents(0)
}
