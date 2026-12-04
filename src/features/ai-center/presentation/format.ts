import type { AiPrice } from '../domain/pricing'

const dateTime = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' })
const integer = new Intl.NumberFormat('pt-BR')
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })
const usd = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'USD', minimumFractionDigits: 2 })
// Abaixo de US$ 1, até 4 casas: chamadas baratas não viram "US$ 0,00" nem são arredondadas para cima.
const usdSmall = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 2,
  maximumFractionDigits: 4,
})
const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })
const percent = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 0 })
const decimal = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 })

export const formatDateTime = (iso: string | null) => (iso ? dateTime.format(new Date(iso)) : '—')
export const formatCount = (value: number) => integer.format(value)
export const formatTokens = (value: number) => compact.format(value)
export const plural = (count: number, one: string, many: string) =>
  `${formatCount(count)} ${count === 1 ? one : many}`

export const formatUsd = (value: number) => (value > 0 && value < 1 ? usdSmall : usd).format(value)
export const formatBrl = (usdValue: number, usdBrl: number) => brl.format(usdValue * usdBrl)
export const formatPercent = (ratio: number) => percent.format(ratio)
export const formatDecimal = (value: number) => decimal.format(value)

/** "2025-11-05" → "05/11/2025" (sem passar por fuso). */
export const formatDay = (day: string) => day.split('-').reverse().join('/')

export const formatPrice = (price: AiPrice) =>
  price.free
    ? 'Gratuito'
    : `${formatUsd(price.inputUsdPerMTok)} entrada · ${formatUsd(price.outputUsdPerMTok)} saída`
