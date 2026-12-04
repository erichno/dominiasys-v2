// Tabela de preços (USD por 1 milhão de tokens). Os provedores não informam preço pela API, então a
// tabela é mantida na Central. Um preço vale para os modelos cujo id começa pelo prefixo; vence o
// prefixo mais longo ('' = todos os modelos do provedor). Espelha public.ai_price_for.
import type { ModelRef } from './ai-center'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export interface AiPrice {
  readonly provider: string
  readonly modelPrefix: string
  readonly inputUsdPerMTok: number
  readonly outputUsdPerMTok: number
  readonly free: boolean
  readonly note: string
  readonly sourceUrl: string | null
  /** Quando o preço foi conferido na página do provedor (AAAA-MM-DD). */
  readonly checkedOn: string
}

export type PriceKey = Pick<AiPrice, 'provider' | 'modelPrefix'>

export const samePrice = (a: PriceKey, b: PriceKey) =>
  a.provider === b.provider && a.modelPrefix === b.modelPrefix

export function priceFor(prices: readonly AiPrice[], ref: ModelRef): AiPrice | null {
  const id = ref.modelId.toLowerCase()
  let best: AiPrice | null = null
  for (const price of prices) {
    if (price.provider !== ref.provider || !id.startsWith(price.modelPrefix.toLowerCase())) continue
    if (!best || price.modelPrefix.length > best.modelPrefix.length) best = price
  }
  return best
}

/** O formulário de preço, como digitado (vírgula decimal aceita). */
export interface PriceDraft {
  readonly provider: string
  readonly modelPrefix: string
  readonly input: string
  readonly output: string
  readonly free: boolean
  readonly note: string
  readonly sourceUrl: string
  readonly checkedOn: string
}

/** Número decimal digitado em pt-BR ou en ("1,25" ou "1.25"); null se não for número ≥ 0. */
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(/\s/g, '')
  if (!/^\d+([.,]\d+)?$/.test(text)) return null
  return Number(text.replace(',', '.'))
}

const invalid = (code: string, message: string) => err(appError(code, message))

export function parsePrice(draft: PriceDraft): Result<AiPrice> {
  if (!draft.provider) return invalid('price-provider', 'Escolha o provedor.')
  const modelPrefix = draft.modelPrefix.trim()
  if (modelPrefix.length > 200 || /\s/.test(modelPrefix)) {
    return invalid('price-prefix', 'O início do código do modelo não pode ter espaços (até 200 caracteres).')
  }
  const input = draft.free ? 0 : parseDecimal(draft.input)
  const output = draft.free ? 0 : parseDecimal(draft.output)
  if (input === null || output === null) {
    return invalid(
      'price-value',
      'Informe os preços de entrada e saída em US$ por 1 milhão de tokens (ex.: 2,50).',
    )
  }
  const note = draft.note.trim()
  if (note.length > 200) return invalid('price-note', 'A observação passa de 200 caracteres.')
  const sourceUrl = draft.sourceUrl.trim()
  if (sourceUrl && !/^https:\/\/\S+$/.test(sourceUrl)) {
    return invalid('price-source', 'A fonte precisa ser um endereço https://.')
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(draft.checkedOn))
    return invalid('price-date', 'Informe quando o preço foi conferido.')
  return ok({
    provider: draft.provider,
    modelPrefix,
    inputUsdPerMTok: input,
    outputUsdPerMTok: output,
    free: draft.free,
    note,
    sourceUrl: sourceUrl || null,
    checkedOn: draft.checkedOn,
  })
}
