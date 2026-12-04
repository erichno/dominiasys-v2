// Custo estimado e freio do orçamento — PURO, testado com Vitest.
//
// As APIs dos provedores não informam preço: a tabela public.ai_prices (editável na Central de IA) é a
// fonte. O custo é gravado no registro de uso NA HORA da chamada; mudar o preço depois não reescreve o passado.
import { AiError, type TokenUsage } from './domain.ts'

/** Preço que vale para um modelo (o do prefixo mais longo do id — ver public.ai_price_for). */
export interface PriceInfo {
  readonly inputUsdPerMTok: number
  readonly outputUsdPerMTok: number
  readonly free: boolean
}

/** tabela: preço da tabela · gratis: modelo gratuito · desconhecido: sem preço · sem_estimativa: não medido (áudio) */
export type PriceSource = 'tabela' | 'gratis' | 'desconhecido' | 'sem_estimativa'

export interface CostEstimate {
  readonly costUsd: number | null
  readonly priceSource: PriceSource
}

export const NO_ESTIMATE: CostEstimate = { costUsd: null, priceSource: 'sem_estimativa' }

/** Custo de uma chamada de texto, em dólar (6 casas). */
export function estimateCost(price: PriceInfo | null, usage: TokenUsage | null): CostEstimate {
  if (price?.free) return { costUsd: 0, priceSource: 'gratis' }
  if (!price) return { costUsd: null, priceSource: 'desconhecido' }
  if (!usage) return NO_ESTIMATE
  const usd = (usage.input * price.inputUsdPerMTok + usage.output * price.outputUsdPerMTok) / 1_000_000
  return { costUsd: Math.round(usd * 1e6) / 1e6, priceSource: 'tabela' }
}

/** Transcrição é cobrada por tempo de áudio, que não medimos: só sabemos quando é gratuita. */
export const estimateTranscriptionCost = (price: PriceInfo | null): CostEstimate =>
  price?.free ? { costUsd: 0, priceSource: 'gratis' } : NO_ESTIMATE

export interface BudgetStatus {
  /** null = sem orçamento definido. */
  readonly limitUsd: number | null
  /** Recusar chamadas ao atingir (senão só avisa na tela). */
  readonly block: boolean
  readonly spentUsd: number
}

const usd = (value: number) => `US$ ${value.toFixed(2).replace('.', ',')}`

/** Com o bloqueio ligado, o mês que atingiu o orçamento não gasta mais. */
export function budgetRefusal(status: BudgetStatus): AiError | null {
  if (!status.block || status.limitUsd === null || status.spentUsd < status.limitUsd) return null
  return new AiError(
    `O orçamento mensal de IA (${usd(status.limitUsd)}) foi atingido. O superadmin pode aumentá-lo na Central de IA → Consumo.`,
    429,
  )
}
