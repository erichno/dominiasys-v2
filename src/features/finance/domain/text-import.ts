// Leitura de texto de extratos de conta e faturas de cartão (colado, extraído de PDF ou de print por OCR).
// Abrir o PDF e o OCR são do navegador: ficam no adaptador DocumentReader (infrastructure/).
import { addMonths, daysInMonth, invoiceYm, ymOf, type FinAccount, type FinEntry } from './finance'
import { fingerprintsFor, friendlyTitle } from './statements'

export { friendlyTitle }

export type DraftLine = {
  /** Data como aparece no documento (compra / movimento). */
  date: string
  description: string
  /** Extrato: entrada positiva, saída negativa. Fatura: compra positiva, crédito/pagamento negativo. */
  amount_cents: number
  installment_no: number | null
  installments_total: number | null
  /** Print cortado: a data do dia não estava visível. */
  uncertain?: boolean
  /** O print mostra o sinal (+/−) do valor: o sentido é conhecido. */
  signed?: boolean
  /** Horário mostrado no app (ajuda a juntar prints que se repetem). */
  time?: string | null
  /** Leitura por IA: o sentido (entrada/saída) foi um palpite. */
  dirUnsure?: boolean
  /** O sentido foi corrigido pela conferência do saldo do dia. */
  flipped?: boolean
}
export type BalanceCheck = { date: string; status: 'ok' | 'fixed' | 'diff'; text: string }
export type ParsedText = {
  lines: DraftLine[]
  format: 'nubank' | 'generico' | 'imagem' | 'visao'
  /** Fatura: vencimento e total lidos do documento. */
  dueDate: string | null
  invoiceTotal: number | null
  /** Extrato: totais declarados no resumo, para conferir com o que foi lido. */
  declared: { in: number; out: number } | null
  /** Print com "Saldo do dia": conferência da soma de cada dia. */
  balanceChecks?: BalanceCheck[]
}

// ---------------------------------------------------------------- utilidades

const MONEY = String.raw`[+-]?\s?(?:R\$\s*)?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{2}`
const TRAILING = new RegExp(String.raw`^(.*?)\s*(${MONEY})\s*(-|CR|DB|C|D)?\s*$`, 'i')
const cents = (raw: string) => {
  const neg = /-/.test(raw)
  const n = Number(raw.replace(/[^\d,]/g, '').replace(',', '.'))
  return Math.round(n * 100) * (neg ? -1 : 1)
}
const pad = (n: number | string) => String(n).padStart(2, '0')
const MONTHS3 = ['JAN', 'FEV', 'MAR', 'ABR', 'MAI', 'JUN', 'JUL', 'AGO', 'SET', 'OUT', 'NOV', 'DEZ']
const clean = (s: string) => s.replace(/\s+/g, ' ').trim()

function splitAmount(line: string): { text: string; cents: number } | null {
  const m = line.match(TRAILING)
  if (!m) return null
  let value = cents(m[2]!)
  const suffix = (m[3] ?? '').toUpperCase()
  if (suffix === '-' || suffix === 'D' || suffix === 'DB') value = -Math.abs(value)
  else if (suffix === 'C' || suffix === 'CR') value = Math.abs(value)
  return { text: m[1]!, cents: value }
}

function installmentOf(desc: string): { no: number | null; total: number | null } {
  const m = [...desc.matchAll(/(?:^|\s)(\d{1,2})\/(\d{1,2})(?=\s|$)/g)].pop()
  if (!m) return { no: null, total: null }
  const no = Number(m[1]),
    total = Number(m[2])
  return total >= 2 && no >= 1 && no <= total ? { no, total } : { no: null, total: null }
}

/** Data sem ano (ou com ano cortado, como "27/02/2") vira a mais recente que não passa da referência. */
function resolveDate(d: string, m: string, yearRaw: string | undefined, ref: string): string | null {
  let y: number
  if (yearRaw && yearRaw.length === 4) y = Number(yearRaw)
  else if (yearRaw && yearRaw.length === 2) y = 2000 + Number(yearRaw)
  else {
    y = Number(ref.slice(0, 4))
    if (`${y}-${m}-${d}` > addDays(ref, 31)) y -= 1
  }
  const dt = new Date(y, Number(m) - 1, Number(d))
  if (dt.getFullYear() !== y || dt.getMonth() !== Number(m) - 1 || dt.getDate() !== Number(d)) return null
  return `${y}-${m}-${d}`
}
function addDays(iso: string, n: number) {
  const t = new Date(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10)) + n)
  return `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`
}

// ---------------------------------------------------------------- extrato no estilo Nubank (data por extenso + blocos de entradas/saídas)

const NU_DATE = /^(\d{1,2})\s+(JAN|FEV|MAR|ABR|MAI|JUN|JUL|AGO|SET|OUT|NOV|DEZ)\.?\s+(\d{4})\b\s*(.*)$/i
const NU_START =
  /^(Transfer[eê]ncia|Compra|Aplica[cç][aã]o|Resgate|Reembolso|Pagamento|D[eé]bito|Cr[eé]dito|Estorno|Saque|Dep[oó]sito|Boleto|Tarifa|Pix|Cashback|Rendimento|Fatura|Recarga|Cobran[cç]a|Juros|IOF)\b/i
const NU_CUT = /\s-\s(?:[•*]{2,}|\d{3}\.\d{3}|\d{2}\.\d{3}\.\d{3})/

function parseNubank(text: string): { lines: DraftLine[]; declared: ParsedText['declared'] } | null {
  const raw = text.split(/\r?\n/).map(clean).filter(Boolean)
  if (!raw.some((l) => NU_DATE.test(l) && /Total de (entradas|sa[ií]das)/i.test(l))) return null
  // Resumo do topo (antes do primeiro dia): maior "+valor" = entradas, maior "-valor" = saídas.
  const head = raw
    .slice(
      0,
      raw.findIndex((l) => NU_DATE.test(l)),
    )
    .join(' ')
  const biggest = (re: RegExp) => Math.max(0, ...[...head.matchAll(re)].map((m) => cents(m[1]!)))
  const dIn = biggest(/\+\s?(\d{1,3}(?:\.\d{3})*,\d{2})/g),
    dOut = biggest(/(?<![\w.,])-\s?(\d{1,3}(?:\.\d{3})*,\d{2})/g)
  const declared = dIn || dOut ? { in: dIn, out: dOut } : null
  const lines: DraftLine[] = []
  let date = '',
    sign = 0
  let desc: string[] = [],
    amount: number | null = null
  const flush = () => {
    if (desc.length && amount !== null && date) {
      let d = clean(desc.join(' '))
      const cut = d.search(NU_CUT)
      if (cut > 0) d = d.slice(0, cut)
      lines.push({
        date,
        description: d,
        amount_cents: sign * Math.abs(amount),
        installment_no: null,
        installments_total: null,
      })
    }
    desc = []
    amount = null
  }
  for (const l of raw) {
    let line = l
    const dm = line.match(NU_DATE)
    if (dm) {
      flush()
      date = `${dm[3]}-${pad(MONTHS3.indexOf(dm[2]!.toUpperCase()) + 1)}-${pad(dm[1]!)}`
      line = dm[4] ?? ''
      if (!line) continue
    }
    if (/^Total de entradas/i.test(line)) {
      flush()
      sign = 1
      continue
    }
    if (/^Total de sa[ií]das/i.test(line)) {
      flush()
      sign = -1
      continue
    }
    if (
      /^(Saldo do dia|Saldo inicial|Saldo final|Rendimento l[ií]quido|Tem alguma d[uú]vida|Extrato gerado|O saldo l[ií]quido|Caso a solu)/i.test(
        line,
      )
    ) {
      flush()
      if (/^(Tem alguma|Caso a|Extrato gerado|O saldo)/i.test(line)) sign = 0
      continue
    }
    if (!date || !sign) continue
    if (
      /^\d+ de \d+$/.test(line) ||
      /^\d{5,}-\d$/.test(line) ||
      /^(MILENA|CNPJ|CPF|\d{2}\s+DE\s)/i.test(line) ||
      /VALORES EM R\$/i.test(line)
    )
      continue
    const amt = splitAmount(line)
    const startsItem = NU_START.test(line)
    if (startsItem || (amt && desc.length && amount !== null)) flush()
    if (amt && /^\+?\s*$/.test(amt.text.replace(/[-+]/g, '')) && desc.length) {
      amount = amt.cents
    } else if (amt && (startsItem || !desc.length)) {
      desc.push(amt.text)
      amount = amt.cents
    } else if (amt && /Ag[eê]ncia|Conta/i.test(amt.text) === false && amount === null && desc.length) {
      desc.push(amt.text)
      amount = amt.cents
    } else if (desc.length || startsItem) desc.push(line)
  }
  flush()
  return lines.length ? { lines, declared } : null
}

// ---------------------------------------------------------------- genérico (linhas com data no início ou no meio e valor no fim)

const ROW_DATE = /(?:^|\s)(\d{2})\/(\d{2})(?:\/(\d{0,4}))?(?=\s)/
const CREDIT_WORDS = /recebid|cr[eé]dito|dep[oó]sito|resgate|estorno|reembolso|rendimento|sal[aá]rio|devolu/i
const CARD_CREDIT = /^(pagamento|pgto|pagto|estorno|devolu|cr[eé]dito)/i

function parseRows(text: string, mode: 'conta' | 'cartao', ref: string): DraftLine[] {
  const out: DraftLine[] = []
  for (const l of text.split(/\r?\n/).map(clean)) {
    const dm = l.match(ROW_DATE)
    if (!dm || dm.index === undefined) continue
    const rest = clean(l.slice(dm.index + dm[0].length))
    if (!/^[^\d\s]/.test(rest) && !/^\d+\s*[A-Za-z]/.test(rest)) continue
    const date = resolveDate(dm[1]!, dm[2]!, dm[3], ref)
    let amt = splitAmount(rest)
    if (!date || !amt) continue
    // Compra internacional: "descrição 19,00 100,95" (US$ e R$); vale o último valor.
    const usd = splitAmount(amt.text)
    let description = amt.text
    if (usd && /^\s*$/.test(usd.text.replace(/[-+]/g, '')) === false) {
      description = usd.text
    }
    description = clean(description)
    if (!description || /^(saldo|total|pagamento m[ií]nimo|valor)/i.test(description)) continue
    let value = amt.cents
    const explicitSign =
      /^[+-]/.test(
        rest.match(new RegExp(MONEY + String.raw`\s*(-|CR|DB|C|D)?\s*$`, 'i'))?.[0].trim() ?? '',
      ) || /(-|CR|DB|C|D)\s*$/i.test(rest)
    if (mode === 'cartao') {
      if (value > 0 && CARD_CREDIT.test(description)) value = -value
    } else if (!explicitSign) {
      value = CREDIT_WORDS.test(description) ? Math.abs(value) : -Math.abs(value)
    }
    const inst = installmentOf(description)
    out.push({
      date,
      description,
      amount_cents: value,
      installment_no: inst.no,
      installments_total: inst.total,
    })
  }
  return out
}

// ---------------------------------------------------------------- print de tela (linha do tempo do app)

const MONTHS_PT = [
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
const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const TL_DATE = new RegExp(
  String.raw`^(?:hoje|ontem)?[,.\s]*(\d{1,2})\s+de\s+(${MONTHS_PT.map(norm).join('|')})(?:\s+de\s+(\d{4}))?$`,
  'i',
)
const TL_AMOUNT = /^([-+−])?\s?R[$S5]\s*(\d{1,3}(?:\.\d{3})*,\d{2}|\d+,\d{2})$/
const TL_METHOD =
  /^(apple pay|google pay|samsung pay|cart[aã]o (f[ií]sico|virtual)|pix|boleto|d[eé]bito|cr[eé]dito)$/i

function cleanOcrName(raw: string) {
  let s = raw.replace(/[|_]+/g, ' ').trim()
  // Ícone da categoria lido como letras soltas no começo ("YO! ", "CS ", "(E) ") e seta no fim ("?", ">").
  for (let i = 0; i < 2; i++) {
    const m = s.match(/^(\S+)\s+(.+)$/)
    if (m && m[1]!.replace(/[^\p{L}\p{N}]/gu, '').length <= 2 && m[2]!.length >= 4) s = m[2]!
  }
  s = s
    .replace(/\s+[^\p{L}\p{N}]{0,2}[A-Z]?[)>?]?\s*$/u, (x) => (x.trim().length <= 2 ? '' : x))
    .replace(/[\s?>)]+$/, '')
  return s
    .replace(/(?<=[a-zà-ú])(?=[A-Z])/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function parseTimeline(text: string, ref: string): DraftLine[] | null {
  const lines = text.split(/\r?\n/).map(clean).filter(Boolean)
  const dated = lines.filter((l) => TL_DATE.test(norm(l))).length
  const amounts = lines.filter((l) => TL_AMOUNT.test(l)).length
  if (!dated || amounts < 2) return null
  const out: DraftLine[] = []
  let date = ''
  let name = ''
  const undated: DraftLine[] = []
  for (const l of lines) {
    const d = norm(l).match(TL_DATE)
    if (d) {
      date = resolveDate(pad(d[1]!), pad(MONTHS_PT.map(norm).indexOf(d[2]!) + 1), d[3], ref) ?? ''
      // Itens do topo do print (dia cortado) ficam com o primeiro dia visível e um aviso.
      if (date) out.push(...undated.splice(0).map((u) => ({ ...u, date, uncertain: true })))
      name = ''
      continue
    }
    const a = l.match(TL_AMOUNT)
    if (a) {
      if (name) {
        const item: DraftLine = {
          date,
          description: name,
          amount_cents: cents(a[2]!) * (a[1] === '-' || a[1] === '−' ? -1 : 1),
          installment_no: null,
          installments_total: null,
          signed: !!a[1],
        }
        if (date) out.push(item)
        else undated.push(item)
      }
      name = ''
      continue
    }
    if (TL_METHOD.test(norm(l)) || /^\d{1,2}:\d{2}/.test(l) || /linha do tempo/i.test(l)) continue
    const n = cleanOcrName(l)
    if (n.replace(/[^\p{L}\p{N}]/gu, '').length >= 3) name = n
  }
  return out.length ? out : null
}

/** Junta textos lidos de prints seguidos: o fim de um print costuma repetir o começo do próximo. */
export function mergeParsed(parts: ParsedText[]): ParsedText {
  const same = (a: DraftLine, b: DraftLine) =>
    a.date === b.date && a.amount_cents === b.amount_cents && norm(a.description) === norm(b.description)
  let acc: DraftLine[] = []
  for (const p of parts) {
    let n = Math.min(acc.length, p.lines.length)
    while (n > 0 && !acc.slice(-n).every((l, i) => same(l, p.lines[i]!))) n--
    acc = acc.concat(p.lines.slice(n))
  }
  return { ...parts[0]!, lines: acc }
}

// ---------------------------------------------------------------- entrada principal

function invoiceMeta(text: string) {
  const due = text.match(/(?:vence em|vencimento)[\s\S]{0,40}?(\d{2})\/(\d{2})\/(\d{4})/i)
  const total =
    text.match(/total desta fatura:?\s*R?\$?\s*([\d.]+,\d{2})/i) ??
    text.match(/valor total [eé]\s*R?\$?\s*([\d.]+,\d{2})/i)
  return {
    dueDate: due ? `${due[3]}-${due[2]}-${due[1]}` : null,
    invoiceTotal: total ? cents(total[1]!) : null,
  }
}

export function parseStatementText(text: string, mode: 'conta' | 'cartao', today: string): ParsedText {
  const meta = invoiceMeta(text)
  const timeline = parseTimeline(text, today)
  if (timeline) {
    // Print com valores negativos explícitos (-R$): o sem sinal é entrada. Sem sinal nenhum, vale o palpite pelas palavras do nome.
    const hasNeg = timeline.some((l) => l.signed && l.amount_cents < 0)
    const lines =
      mode === 'conta'
        ? timeline.map((l) =>
            l.signed || hasNeg
              ? l
              : { ...l, amount_cents: CREDIT_WORDS.test(l.description) ? l.amount_cents : -l.amount_cents },
          )
        : timeline
    return { lines, format: 'imagem', dueDate: null, invoiceTotal: null, declared: null }
  }
  if (mode === 'conta') {
    const nu = parseNubank(text)
    if (nu)
      return { lines: nu.lines, format: 'nubank', dueDate: null, invoiceTotal: null, declared: nu.declared }
  }
  const ref = mode === 'cartao' && meta.dueDate ? meta.dueDate : today
  const lines = parseRows(text, mode, ref)
  return { lines, format: 'generico', dueDate: meta.dueDate, invoiceTotal: meta.invoiceTotal, declared: null }
}

// ---------------------------------------------------------------- prontos para gravar

export function toStatementLines(lines: DraftLine[]) {
  const rows = lines.map((l) => ({
    posted_on: l.date,
    description: l.description,
    amount_cents: l.amount_cents,
  }))
  return fingerprintsFor(
    rows,
    rows.map(() => null),
  )
}

/** Mês da fatura que está sendo importada, a partir do vencimento lido. */
export function invoiceMonthFor(card: Pick<FinAccount, 'closing_day' | 'due_day'>, dueDate: string) {
  const dueYm = ymOf(dueDate)
  return (card.due_day ?? 1) < (card.closing_day ?? 1) ? addMonths(dueYm, -1) : dueYm
}

/** Data do lançamento no cartão: a da compra, ou (compras parceladas antigas) o fechamento da fatura importada. */
export function entryDateFor(
  purchase: string,
  card: Pick<FinAccount, 'closing_day'>,
  targetYm: string | null,
) {
  const closing = card.closing_day ?? 31
  if (!targetYm || invoiceYm(purchase, closing) === targetYm) return { date: purchase, moved: false }
  return { date: `${targetYm}-${pad(Math.min(closing, daysInMonth(targetYm)))}`, moved: true }
}

const key2 = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2)
    .slice(0, 2)
    .join(' ')

/** Lançamento já cadastrado que parece ser o mesmo (mesmo valor, mesma conta e data próxima). */
export function findSimilarEntry(
  line: Pick<DraftLine, 'date' | 'amount_cents'>,
  entries: FinEntry[],
  accountId: string,
  days = 3,
): FinEntry | null {
  const day = (iso: string) =>
    Date.UTC(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)) - 1, Number(iso.slice(8, 10))) / 86400000
  return (
    entries.find(
      (e) =>
        e.account_id === accountId &&
        Math.abs(e.amount_cents) === Math.abs(line.amount_cents) &&
        Math.abs(day(e.entry_date) - day(line.date)) <= days,
    ) ?? null
  )
}

/** Categoria da última compra parecida (mesmas duas primeiras palavras). */
export function guessEntryCategory(description: string, entries: FinEntry[]): string | null {
  const k = key2(description)
  if (!k) return null
  for (let i = entries.length - 1; i >= 0; i--) {
    const e = entries[i]!
    if (e.kind === 'saida' && e.category_id && key2(e.description) === k) return e.category_id
  }
  return null
}
