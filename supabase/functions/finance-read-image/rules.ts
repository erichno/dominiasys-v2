// Leitura de prints de extrato/fatura por IA com visão — regras PURAS (sem Deno, sem rede), testadas com Vitest.
// A IA devolve cada lançamento; aqui tudo é conferido antes de chegar ao painel: data válida e não futura,
// valor positivo em centavos, sentido (entrada/saída) já aplicado no sinal, textos limpos.
import { field, str } from '../_shared/json.ts'
import type { AiImage } from '../_shared/ai/domain.ts'

export const READ_FORMAT = `{"lines": [{"date": "AAAA-MM-DD"|null, "time": "HH:MM"|null, "type": string, "name": string|null, "amount": number, "direction": "entrada"|"saida", "direction_sure": boolean, "installment_no": number|null, "installments_total": number|null}], "day_balances": [{"date": "AAAA-MM-DD", "balance": number}], "due_date": "AAAA-MM-DD"|null, "invoice_total": number|null, "note": string|null}`

export type ReadLine = {
  date: string | null
  time: string | null
  description: string
  /** Extrato: entrada positiva, saída negativa. Fatura: compra positiva, crédito/pagamento negativo. */
  amount_cents: number
  direction_sure: boolean
  installment_no: number | null
  installments_total: number | null
}
export type ReadResult = {
  lines: ReadLine[]
  dayBalances: { date: string; balance_cents: number }[]
  dueDate: string | null
  invoiceTotal: number | null
  note: string | null
}

/** "1.581,26", "R$ 1581.26", 1581.26 → 158126. Sem número → null. */
export function toCents(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) : null
  if (typeof v !== 'string') return null
  const s = v.replace(/[^\d.,-]/g, '')
  if (!/\d/.test(s)) return null
  const neg = s.includes('-')
  const body = s.replace(/-/g, '')
  const dec = Math.max(body.lastIndexOf(','), body.lastIndexOf('.'))
  // O último separador é decimal quando tem 1–2 dígitos depois; senão é milhar.
  const hasDecimals = dec >= 0 && body.length - dec - 1 <= 2 && body.length - dec - 1 >= 1
  const intPart = (hasDecimals ? body.slice(0, dec) : body).replace(/[.,]/g, '')
  const frac = hasDecimals ? body.slice(dec + 1).padEnd(2, '0') : '00'
  const n = Number(`${intPart || '0'}.${frac}`)
  return Number.isFinite(n) ? Math.round(n * 100) * (neg ? -1 : 1) : null
}

function isoOk(s: unknown): string | null {
  const m = typeof s === 'string' ? s.trim().match(/^(\d{4})-(\d{2})-(\d{2})/) : null
  if (!m) return null
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
    ? `${m[1]}-${m[2]}-${m[3]}`
    : null
}
const shiftYear = (iso: string, by: number) => `${Number(iso.slice(0, 4)) + by}${iso.slice(4)}`

/** Data que a IA devolveu: se cair depois de hoje (ano faltando), volta um ano. Fora de 5 anos, descarta. */
function sane(iso: string | null, today: string): string | null {
  if (!iso) return null
  const t = new Date(Number(today.slice(0, 4)), Number(today.slice(5, 7)) - 1, Number(today.slice(8, 10)) + 1)
  const limit = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`
  let d = iso
  if (d > limit) d = shiftYear(d, -1)
  if (d > limit || d < shiftYear(today, -5)) return null
  return d
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

export function sanitizeRead(parsed: unknown, mode: 'conta' | 'cartao', today: string): ReadResult {
  const lines: ReadLine[] = []
  for (const r of list(field(parsed, 'lines')).slice(0, 400)) {
    const abs = toCents(field(r, 'amount'))
    if (abs === null || abs === 0) continue
    const description = [str(field(r, 'type'), 80), str(field(r, 'name'), 120)].filter(Boolean).join(' ')
    if (!description) continue
    const entrada = field(r, 'direction') === 'entrada'
    // Conta: entrada +, saída −. Cartão: compra (saída) +, crédito/pagamento (entrada) −.
    const sign = mode === 'conta' ? (entrada ? 1 : -1) : entrada ? -1 : 1
    const total = Math.round(Number(field(r, 'installments_total')))
    const no = Math.round(Number(field(r, 'installment_no')))
    const inst = total >= 2 && total <= 99 && no >= 1 && no <= total
    const rawTime = field(r, 'time')
    const time =
      typeof rawTime === 'string' && /^\d{1,2}:\d{2}/.test(rawTime.trim())
        ? rawTime.trim().slice(0, 5).padStart(5, '0')
        : null
    lines.push({
      date: sane(isoOk(field(r, 'date')), today),
      time,
      description,
      amount_cents: sign * Math.abs(abs),
      direction_sure: field(r, 'direction_sure') !== false,
      installment_no: inst ? no : null,
      installments_total: inst ? total : null,
    })
  }
  const dayBalances: ReadResult['dayBalances'] = []
  for (const b of list(field(parsed, 'day_balances')).slice(0, 120)) {
    const date = sane(isoOk(field(b, 'date')), today)
    const cents = toCents(field(b, 'balance'))
    if (date && cents !== null && !dayBalances.some((x) => x.date === date))
      dayBalances.push({ date, balance_cents: cents })
  }
  const due = isoOk(field(parsed, 'due_date'))
  const total = toCents(field(parsed, 'invoice_total'))
  return {
    lines,
    dayBalances,
    dueDate: mode === 'cartao' ? due : null,
    invoiceTotal: mode === 'cartao' && total && total > 0 ? total : null,
    note: str(field(parsed, 'note'), 300) || null,
  }
}

const MIMES = ['image/jpeg', 'image/png', 'image/webp']
const ISO = /^\d{4}-\d{2}-\d{2}$/

export type ReadCommand = { mode: 'conta' | 'cartao'; images: AiImage[]; today: string }

/**
 * Pedido de leitura: até 3 imagens válidas. A data de hoje vem do navegador (fuso de quem usa); fora do formato
 * ou a mais de 2 dias do relógio do servidor, vale a do servidor (`serverToday`, já em Brasília).
 */
export function parseReadCommand(body: Record<string, unknown>, serverToday: string): ReadCommand | string {
  const mode = body.mode === 'cartao' ? 'cartao' : 'conta'
  const images = list(body.images)
    .slice(0, 3)
    .map((i) => ({ mime: String(field(i, 'mime') ?? ''), data: String(field(i, 'data') ?? '') }))
    .filter(
      (i) => MIMES.includes(i.mime) && /^[A-Za-z0-9+/=]+$/.test(i.data) && i.data.length < 7_000_000,
    ) as AiImage[]
  if (!images.length) return 'Envie o print do extrato ou da fatura (JPG, PNG ou WebP).'
  const claimed = typeof body.today === 'string' && ISO.test(body.today) ? body.today : serverToday
  const today =
    Math.abs(Date.parse(claimed) - Date.parse(serverToday)) <= 2 * 86_400_000 ? claimed : serverToday
  return { mode, images, today }
}

/** O pedido de texto que acompanha as imagens (o formato da resposta vai aqui, não no prompt editável). */
export function readUserMessage(command: ReadCommand): string {
  return [
    `hoje: ${command.today}`,
    command.mode === 'cartao'
      ? 'Tipo de documento: FATURA DE CARTÃO DE CRÉDITO (compras = saida; pagamento/estorno/crédito = entrada).'
      : 'Tipo de documento: EXTRATO DE CONTA CORRENTE (entrada = dinheiro que entrou; saida = dinheiro que saiu).',
    command.images.length > 1
      ? `${command.images.length} imagens anexadas, em ordem (Imagem 1, Imagem 2…); leia todas e devolva os lançamentos de todas, sem repetir os que aparecem em duas imagens.`
      : '1 imagem anexada (Imagem 1).',
    `Responda SÓ com um JSON neste formato:\n${READ_FORMAT}`,
  ].join('\n')
}
