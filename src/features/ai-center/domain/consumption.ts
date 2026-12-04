// Consumo da IA: chamadas, tokens e custo ESTIMADO (tokens × tabela de preços), e o orçamento mensal.
import { parseDecimal } from './pricing'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export interface UsageTotals {
  readonly calls: number
  readonly errors: number
  readonly inputTokens: number
  readonly outputTokens: number
  readonly costUsd: number
  /** Chamadas sem estimativa (modelo sem preço na tabela ou cobrança que não medimos). */
  readonly unpriced: number
}

export type UsagePeriod = 'today' | 'week' | 'month' | 'prevMonth' | 'last30'

export interface UsageByPurpose extends Omit<UsageTotals, 'unpriced'> {
  readonly purpose: string
}

export interface UsageByModel extends Omit<UsageTotals, 'unpriced' | 'errors'> {
  readonly provider: string
  readonly modelId: string
  readonly unpriced: boolean
}

export interface AiBudget {
  /** null = sem orçamento. */
  readonly monthlyUsd: number | null
  /** Ao atingir o orçamento, recusar as chamadas do mês (senão só avisa). */
  readonly block: boolean
  /** Cotação usada só para mostrar valores em reais. */
  readonly usdBrl: number
}

export interface UsageReport {
  readonly totals: Readonly<Record<UsagePeriod, UsageTotals>>
  readonly daily: readonly { readonly day: string; readonly calls: number; readonly costUsd: number }[]
  /** Mês corrente. */
  readonly byPurpose: readonly UsageByPurpose[]
  readonly byModel: readonly UsageByModel[]
  /** Gasto do mês até hoje, projetado para o mês inteiro. */
  readonly monthProjectionUsd: number
  readonly budget: AiBudget
}

/** Uma chamada no extrato. */
export interface UsageCall {
  readonly id: number
  readonly occurredAt: string
  readonly purpose: string
  readonly kind: 'texto' | 'transcricao'
  readonly provider: string
  readonly modelId: string
  readonly ok: boolean
  readonly durationMs: number
  readonly inputTokens: number | null
  readonly outputTokens: number | null
  readonly costUsd: number | null
  readonly priceSource: 'tabela' | 'gratis' | 'desconhecido' | 'sem_estimativa' | null
  readonly error: string | null
}

export interface UsageCallFilter {
  readonly purpose?: string
  readonly onlyErrors?: boolean
}

export type BudgetLevel = 'sem_orcamento' | 'ok' | 'atencao' | 'estourado'

/** Situação do mês frente ao orçamento: atenção a partir de 80%. */
export function budgetLevel(
  spentUsd: number,
  budget: AiBudget,
): { level: BudgetLevel; ratio: number | null } {
  if (budget.monthlyUsd === null) return { level: 'sem_orcamento', ratio: null }
  const ratio = spentUsd / budget.monthlyUsd
  return { level: ratio >= 1 ? 'estourado' : ratio >= 0.8 ? 'atencao' : 'ok', ratio }
}

export interface BudgetDraft {
  readonly monthly: string
  readonly block: boolean
  readonly usdBrl: string
}

export function parseBudget(draft: BudgetDraft): Result<AiBudget> {
  const monthlyText = draft.monthly.trim()
  const monthly = monthlyText ? parseDecimal(monthlyText) : null
  if (monthlyText && (monthly === null || monthly <= 0)) {
    return err(
      appError(
        'budget-invalid',
        'Informe o orçamento em US$ (ex.: 50) ou deixe em branco para não ter limite.',
      ),
    )
  }
  if (draft.block && monthly === null) {
    return err(
      appError('budget-block-without-limit', 'Para bloquear ao atingir o orçamento, defina o orçamento.'),
    )
  }
  const usdBrl = parseDecimal(draft.usdBrl)
  if (usdBrl === null || usdBrl <= 0)
    return err(appError('budget-rate', 'Informe a cotação do dólar (ex.: 5,50).'))
  return ok({ monthlyUsd: monthly, block: draft.block, usdBrl })
}
