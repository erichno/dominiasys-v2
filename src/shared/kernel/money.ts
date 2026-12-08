/** Valores em reais trafegam como CENTAVOS inteiros (nunca float): 1234.56 → 123456. */

const BRL = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export const formatCents = (cents: number): string => BRL.format(cents / 100).replace(/ /g, ' ')

/**
 * Lê o que a pessoa digitou ("1.234,56", "1234,5", "1234") e devolve centavos; `null` se não for um valor
 * válido e não negativo. Vazio vale 0.
 */
export function parseMoneyToCents(input: string): number | null {
  const text = input.replace(/R\$|\s/g, '')
  if (text === '') return 0
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+(,\d{1,2})?$/.test(text)) return null
  const [integer = '', fraction = ''] = text.replace(/\./g, '').split(',')
  return Number(integer) * 100 + Number(fraction.padEnd(2, '0'))
}

/** Centavos no formato que a pessoa digita ("1234,50"), para preencher campos de edição. */
export const centsToInput = (cents: number): string =>
  (cents / 100).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
    useGrouping: false,
  })

/** "2026-12-04" → "04/12/2026" (sem passar por Date: não sofre com fuso horário). */
export function formatIsoDate(iso: string | null | undefined): string {
  const match = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/)
  return match ? `${match[3]}/${match[2]}/${match[1]}` : ''
}

/** Data de hoje (calendário local) como "YYYY-MM-DD". */
export function todayIso(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0')
  const day = String(now.getDate()).padStart(2, '0')
  return `${now.getFullYear()}-${month}-${day}`
}

const MONTHS = [
  'janeiro',
  'fevereiro',
  'março',
  'abril',
  'maio',
  'junho',
  'julho',
  'agosto',
  'setembro',
  'outubro',
  'novembro',
  'dezembro',
]

/** "2026-12-04" → "4 de dezembro de 2026" (vazio se a data for inválida). */
export function longDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  const month = match ? MONTHS[Number(match[2]) - 1] : undefined
  if (!match || !month) return ''
  return `${Number(match[3])} de ${month} de ${match[1]}`
}

/** Soma `months` meses a uma data "YYYY-MM-DD" mantendo o dia (ou o último dia do mês, se não existir). */
export function addMonths(iso: string, months: number): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso)
  if (!match) return ''
  const total = Number(match[1]) * 12 + (Number(match[2]) - 1) + months
  const year = Math.floor(total / 12)
  const month = (total % 12) + 1
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const day = Math.min(Number(match[3]), lastDay)
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}
