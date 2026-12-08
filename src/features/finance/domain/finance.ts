// Finanças — tipos, datas e dinheiro, e os cálculos do caixa (regras PURAS, sem banco nem React).
// Trazido do módulo Finanças do projeto de referência; as leituras e escritas no banco ficam no adaptador
// (infrastructure/) atrás das portas (application/ports.ts).
import type { CostAccount, CostNature } from './costs'
import type { TaxSettings } from './tax'

export type AccountKind = 'conta' | 'cartao'
export type EntryKind = 'entrada' | 'saida'
export type EntryStatus = 'recebido' | 'a_receber' | 'pago' | 'em_aberto' | 'programado'

export type FinAccount = {
  id: string
  name: string
  kind: AccountKind
  last4: string | null
  opening_balance_cents: number
  opening_date: string | null
  closing_day: number | null
  due_day: number | null
  limit_cents: number | null
  /** Cor do cartão (#rrggbb) usada nas tags e faixas das listas; null = sugerida pelo nome. */
  color: string | null
  position: number
  archived_at: string | null
}
export type FinCategory = {
  id: string
  kind: EntryKind
  name: string
  counts_revenue: boolean
  /** Saída que representa o pagamento da fatura de cartão: move o caixa, mas não é custo (os itens do cartão é que são). */
  settles_card: boolean
  /** Entrada de aporte de capital (dinheiro de fora da empresa): destacada na Visão geral. */
  is_aporte: boolean
  /** Entrada de venda extra (avulsa, depois do contrato): não é contrato fechado, é somada à parte nos relatórios de vendas. */
  is_extra: boolean
  /** Só saída: entra na folha de salários do Fator R do Simples (salários, pró-labore, encargos). */
  counts_payroll: boolean
  /** Só saída: natureza padrão do custo (fixo, variável, misto) para quem não tem conta de custo classificada. */
  cost_nature: CostNature | null
  /** Misto: parte fixa em pontos-base (10000 = 100%). */
  cost_fixed_bps: number | null
  position: number
  archived_at: string | null
}
export type FinEntry = {
  id: string
  kind: EntryKind
  description: string
  amount_cents: number
  entry_date: string
  status: EntryStatus
  category_id: string | null
  account_id: string
  payment_method: string | null
  installment_no: number | null
  installments_total: number | null
  invoice_issued: boolean | null
  personal: boolean
  notes: string | null
  source_kind: string | null
  source_ref: string | null
  /** Lote de importação que criou este lançamento. */
  batch_id?: string | null
  /** O que o banco escreveu; `description` é o nome real que a pessoa usa. */
  bank_description?: string | null
  /** Como a entrada conta nos contratos fechados. null = automático (ver `classifyIncome`, em financeAnnual). */
  contract_role?: RoleOverride | null
  /** Só saída: correção da natureza deste lançamento (vence a conta de custo e a categoria). */
  cost_nature?: CostNature | null
  cost_fixed_bps?: number | null
}
/** Correção manual do automático: contrato novo, parcela de contrato já fechado, venda extra (extensão do contrato) ou outra entrada (devolução, avulso). */
export type RoleOverride = 'novo' | 'parcela' | 'extra' | 'outra'
export type FinFund = {
  id: string
  name: string
  code: string
  target_cents: number
  rule_text: string
  percent_bps: number | null
  fixed_cents: number | null
  position: number
  archived_at: string | null
}
/** reservado = separado, ainda na conta; aplicado = enviado à caixinha (move o caixa). Resgate = aplicado negativo. */
export type FundMoveStatus = 'reservado' | 'aplicado' | 'programado'
/** movimento = aplicação/resgate (move o caixa); abertura = saldo que o fundo já tinha; rendimento = juros; ajuste = conciliação com o saldo real da caixinha. Só movimento mexe no caixa. */
export type FundMoveKind = 'movimento' | 'abertura' | 'rendimento' | 'ajuste'
export type ImportBatch = {
  id: string
  label: string
  source: string
  summary: Record<string, number | string>
  created_at: string
  reverted_at: string | null
}
export type FinFundMove = {
  id: string
  fund_id: string
  move_date: string
  description: string
  amount_cents: number
  status: FundMoveStatus
  entry_id: string | null
  kind: FundMoveKind
  affects_cash: boolean
  batch_id: string | null
  account_id: string | null
}
export type FinSettings = {
  revenue_goal_cents: number
  break_even_cents: number
  mei_limit_cents: number
  show_projection: boolean
} & TaxSettings
export type OpexItem = { id: string; label: string; amount_cents: number; position: number }
export type MixItem = {
  id: string
  name: string
  unit_cents: number
  position: number
  archived_at: string | null
}
export type MixPlan = { month: string; item_id: string; qty: number }
export type LineStatus = 'pendente' | 'conciliado' | 'ignorado'
export type StatementLine = {
  id: string
  import_id: string
  account_id: string
  posted_on: string
  description: string
  amount_cents: number
  fingerprint: string
  status: LineStatus
  entry_id: string | null
}
export type StatementImport = {
  id: string
  account_id: string
  filename: string
  period_start: string | null
  period_end: string | null
  line_count: number
  created_at: string
}

export type FinData = {
  /** Contas de custo classificadas (nome do gasto → fixo/variável/misto). */
  costAccounts: CostAccount[]
  accounts: FinAccount[]
  categories: FinCategory[]
  entries: FinEntry[]
  funds: FinFund[]
  moves: FinFundMove[]
  settings: FinSettings
  opex: OpexItem[]
  mixItems: MixItem[]
  mixPlan: MixPlan[]
  lines: StatementLine[]
  imports: StatementImport[]
  batches: ImportBatch[]
}

export const STATUS_LABEL: Record<EntryStatus, string> = {
  recebido: 'Recebido',
  a_receber: 'A receber',
  pago: 'Pago',
  em_aberto: 'Em aberto',
  programado: 'Programado',
}
/** Ciclo do clique na etiqueta de status (um por tipo). */
export const STATUS_CYCLE: Record<EntryStatus, EntryStatus> = {
  recebido: 'a_receber',
  a_receber: 'recebido',
  pago: 'em_aberto',
  em_aberto: 'programado',
  programado: 'pago',
}
export const STATUSES_BY_KIND: Record<EntryKind, EntryStatus[]> = {
  entrada: ['recebido', 'a_receber'],
  saida: ['pago', 'em_aberto', 'programado'],
}
export const isDone = (s: EntryStatus) => s === 'recebido' || s === 'pago'

export const PAYMENT_METHODS = [
  'PIX à vista',
  'PIX parcelado',
  'Boleto',
  'Cartão de crédito',
  'Cartão de débito',
  'Débito em conta',
  'Transferência',
  'Dinheiro',
  'Outro',
]

/** Segmentos e tipos de custo sugeridos (botão "Usar sugestões" no primeiro acesso). */
export const SUGGESTED_INCOME: { name: string; counts_revenue: boolean }[] = [
  { name: 'Consulting', counts_revenue: true },
  { name: 'Solutions', counts_revenue: true },
  { name: 'Academy', counts_revenue: true },
  { name: 'Products', counts_revenue: true },
  { name: 'Venda extra', counts_revenue: true },
  { name: 'Aporte extra', counts_revenue: false },
  { name: 'Reembolso', counts_revenue: false },
  { name: 'Rendimento', counts_revenue: false },
  { name: 'Outros', counts_revenue: true },
]
export const SUGGESTED_COST = [
  'Salários e encargos',
  'Pró-labore',
  'Mão de obra (terceiros)',
  'DAS (Simples Nacional)',
  'Impostos e taxas',
  'Contas fixas',
  'Cartões',
  'Softwares',
  'Infraestrutura e nuvem',
  'Marketing',
  'Investimento',
  'Deslocamento',
  'Alimentação',
  'Outros',
]

/** Categoria de saída que entra na folha do Fator R (salários, pró-labore, encargos — não terceiros PJ). */
export const isPayrollName = (name: string) => /sal[áa]rio|pr[óo].?labore|encargo|folha|inss|fgts/i.test(name)

/** Categoria de entrada que marca venda extra (extensão de um contrato já fechado) pelo nome. */
export const isExtraName = (name: string) => /venda.*extra|extra.*venda|foto.*extra|extra.*foto/i.test(name)

/** Linhas das categorias sugeridas que ainda não existem (botão "Usar sugestões"). */
export function suggestedCategoryRows(existing: Pick<FinCategory, 'kind' | 'name'>[]) {
  const has = new Set(existing.map((c) => `${c.kind}:${c.name.toLowerCase()}`))
  return [
    ...SUGGESTED_INCOME.map((c, i) => ({
      kind: 'entrada' as const,
      name: c.name,
      counts_revenue: c.counts_revenue,
      is_aporte: /aporte/i.test(c.name),
      is_extra: isExtraName(c.name),
      settles_card: false,
      counts_payroll: false,
      position: i,
    })),
    ...SUGGESTED_COST.map((name, i) => ({
      kind: 'saida' as const,
      name,
      counts_revenue: true,
      is_aporte: false,
      is_extra: false,
      settles_card: /cart[ãa]o|cart[õo]es|fatura/i.test(name),
      counts_payroll: isPayrollName(name),
      position: i,
    })),
  ].filter((r) => !has.has(`${r.kind}:${r.name.toLowerCase()}`))
}

// ---------------------------------------------------------------- datas e dinheiro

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
export const monthName = (m: number) => MONTHS[m] ?? ''
export const monthShort = (m: number) => MONTHS[m]!.slice(0, 3).toUpperCase()

export const ymOf = (date: string) => date.slice(0, 7)
export const parseYm = (ym: string) => ({ y: Number(ym.slice(0, 4)), m: Number(ym.slice(5, 7)) - 1 })
export const mkYm = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`
export function addMonths(ym: string, n: number) {
  const { y, m } = parseYm(ym)
  const t = y * 12 + m + n
  return mkYm(Math.floor(t / 12), ((t % 12) + 12) % 12)
}
export const daysInMonth = (ym: string) => {
  const { y, m } = parseYm(ym)
  return new Date(y, m + 1, 0).getDate()
}
export function addMonthsToDate(date: string, n: number) {
  const ym = addMonths(ymOf(date), n)
  const day = Math.min(Number(date.slice(8, 10)), daysInMonth(ym))
  return `${ym}-${String(day).padStart(2, '0')}`
}
export const todayIso = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
/** Dia (no fuso do navegador) de um instante ISO — evita mostrar "amanhã" para algo feito à noite. */
export const localDateOf = (iso: string) => {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
export const dateBr = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`
export const dayMonthBr = (date: string) => `${date.slice(8, 10)}/${date.slice(5, 7)}`
export const daysBetween = (a: string, b: string) =>
  Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${b}T12:00:00Z`)) / 86_400_000)
export const monthLabel = (ym: string) => `${MONTHS[parseYm(ym).m]} de ${parseYm(ym).y}`

export function brl(cents: number) {
  const abs = Math.abs(cents) / 100
  const s = abs.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  return `${cents < 0 ? '−' : ''}R$ ${s}`
}
export const brlK = (cents: number) =>
  `R$ ${(cents / 100000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil`
/** "1.234,56", "1234.56", "1234,5" → centavos; null se não for um número válido. */
export function parseMoney(raw: string): number | null {
  let s = raw.replace(/[^\d.,-]/g, '').trim()
  if (!s) return null
  const neg = s.startsWith('-')
  s = s.replace(/-/g, '')
  const lastComma = s.lastIndexOf(','),
    lastDot = s.lastIndexOf('.')
  if (lastComma >= 0 && lastDot >= 0) {
    const dec = Math.max(lastComma, lastDot)
    s = s.slice(0, dec).replace(/[.,]/g, '') + '.' + s.slice(dec + 1)
  } else if (lastComma >= 0) s = s.replace(',', '.')
  else if (lastDot >= 0 && s.length - lastDot - 1 === 3 && s.indexOf('.') === lastDot) s = s.replace('.', '')
  const n = Number(s)
  if (!Number.isFinite(n)) return null
  const cents = Math.round(n * 100)
  return neg ? -cents : cents
}
export const moneyField = (cents: number | null | undefined) =>
  cents ? (cents / 100).toFixed(2).replace('.', ',') : ''

// ---------------------------------------------------------------- erros

export type MonthTotals = {
  ym: string
  income: number
  expense: number
  incomeDone: number
  incomePending: number
  expenseDone: number
  expenseOpen: number
  fundNet: number
  ini: number
  /** Saldo que estará na conta no último dia (o que já saiu e entrou, mais o programado). */
  fim: number
  /** Saldo na conta hoje, para bater com o banco: só o que já foi recebido/pago (acumulado até o fim do mês). */
  nowBalance: number
  /** A receber e a pagar ainda sem baixa, acumulados até o fim do mês (valor e quantidade). saldo final = hoje + a receber − a pagar. */
  pendIncome: number
  pendExpense: number
  pendIncomeN: number
  pendExpenseN: number
  /** Reservas das vendas ainda não enviadas aos fundos (até o fim do mês; só do mês corrente em diante). */
  reserved: number
  /** Resgates de fundo programados (ainda não feitos) até o fim do mês: dinheiro que volta para a conta. */
  scheduled: number
  /** O que sobra de verdade no último dia: saldo final, menos o que vai para os fundos, mais os resgates programados. */
  projected: number
  /** false = mês anterior à abertura do controle (sem saldo). */
  tracked: boolean
}

/** Lançamentos que movem o caixa: os de conta (os de cartão só entram quando a fatura é paga) e posteriores à abertura. */
export function cashEntries(data: Pick<FinData, 'accounts' | 'entries'>) {
  const acc = new Map(data.accounts.map((a) => [a.id, a]))
  return data.entries.filter((e) => {
    const a = acc.get(e.account_id)
    return a?.kind === 'conta' && (!a.opening_date || e.entry_date >= a.opening_date)
  })
}

/** Encadeia o saldo mês a mês: saldo final = inicial + entradas − saídas − aplicações líquidas em fundos. */
export function monthSeries(data: FinData, fromYm: string, toYm: string): MonthTotals[] {
  const cash = cashEntries(data)
  const byMonth = new Map<string, FinEntry[]>()
  for (const e of cash) {
    const k = ymOf(e.entry_date)
    byMonth.set(k, [...(byMonth.get(k) ?? []), e])
  }
  const fundByMonth = new Map<string, number>()
  // Só o que já foi enviado à caixinha (ou resgatado) move o caixa; reserva ainda está na conta.
  for (const m of data.moves)
    if (m.status === 'aplicado' && m.affects_cash)
      fundByMonth.set(ymOf(m.move_date), (fundByMonth.get(ymOf(m.move_date)) ?? 0) + m.amount_cents)
  // Reservas ainda na conta: o dinheiro já tem destino, então não "sobra". Contam do mês corrente em diante.
  const reservedMoves = data.moves.filter((m) => m.status === 'reservado' && m.amount_cents > 0)
  const scheduledMoves = data.moves.filter((m) => m.status === 'programado' && m.amount_cents < 0)
  const nowYm = todayIso().slice(0, 7)
  const opening = new Map<string, number>()
  let start: string | null = null
  for (const a of data.accounts) {
    if (a.kind !== 'conta' || !a.opening_date || a.archived_at) continue
    const k = ymOf(a.opening_date)
    opening.set(k, (opening.get(k) ?? 0) + a.opening_balance_cents)
    if (!start || k < start) start = k
  }
  const out: MonthTotals[] = []
  let carry = 0
  let carryNow = 0,
    pendIn = 0,
    pendOut = 0,
    pendInN = 0,
    pendOutN = 0
  const begin = start && start < fromYm ? start : fromYm
  for (let ym = begin; ym <= toYm; ym = addMonths(ym, 1)) {
    const list = byMonth.get(ym) ?? []
    const tracked = !!start && ym >= start
    if (tracked) {
      carry += opening.get(ym) ?? 0
      carryNow += opening.get(ym) ?? 0
    }
    const sum = (f: (e: FinEntry) => boolean) => list.filter(f).reduce((a, e) => a + e.amount_cents, 0)
    const income = sum((e) => e.kind === 'entrada')
    const expense = sum((e) => e.kind === 'saida')
    const fundNet = fundByMonth.get(ym) ?? 0
    const ini = tracked ? carry : 0
    const fim = tracked ? ini + income - expense - fundNet : 0
    if (tracked) {
      carry = fim
      const done = (kind: EntryKind) => list.filter((e) => e.kind === kind && isDone(e.status))
      const open = (kind: EntryKind) => list.filter((e) => e.kind === kind && !isDone(e.status))
      carryNow +=
        done('entrada').reduce((a, e) => a + e.amount_cents, 0) -
        done('saida').reduce((a, e) => a + e.amount_cents, 0) -
        fundNet
      pendIn += open('entrada').reduce((a, e) => a + e.amount_cents, 0)
      pendOut += open('saida').reduce((a, e) => a + e.amount_cents, 0)
      pendInN += open('entrada').length
      pendOutN += open('saida').length
    }
    const reserved =
      tracked && ym >= nowYm
        ? reservedMoves.filter((m) => ymOf(m.move_date) <= ym).reduce((a, m) => a + m.amount_cents, 0)
        : 0
    const scheduled =
      tracked && ym >= nowYm
        ? -scheduledMoves.filter((m) => ymOf(m.move_date) <= ym).reduce((a, m) => a + m.amount_cents, 0)
        : 0
    if (ym >= fromYm)
      out.push({
        ym,
        income,
        expense,
        incomeDone: sum((e) => e.kind === 'entrada' && isDone(e.status)),
        incomePending: sum((e) => e.kind === 'entrada' && !isDone(e.status)),
        expenseDone: sum((e) => e.kind === 'saida' && isDone(e.status)),
        expenseOpen: sum((e) => e.kind === 'saida' && !isDone(e.status)),
        fundNet,
        ini,
        fim,
        nowBalance: tracked ? carryNow : 0,
        pendIncome: tracked ? pendIn : 0,
        pendExpense: tracked ? pendOut : 0,
        pendIncomeN: tracked ? pendInN : 0,
        pendExpenseN: tracked ? pendOutN : 0,
        reserved,
        scheduled,
        projected: fim - reserved + scheduled,
        tracked,
      })
  }
  return out
}

/** Conta corrente padrão para movimentos de fundo: a mais antiga em abertura. */
export function defaultAccountId(accounts: FinAccount[]) {
  return (
    [...accounts]
      .filter((a) => a.kind === 'conta' && !a.archived_at)
      .sort(
        (a, b) =>
          (a.opening_date ?? '9999').localeCompare(b.opening_date ?? '9999') || a.position - b.position,
      )[0]?.id ?? ''
  )
}

/**
 * Saldo de cada conta corrente "hoje" (só o que já foi recebido e pago, até o fim do mês), para bater com o banco.
 * `rest` é o que não tem conta (movimento de fundo antigo, conta arquivada): a soma de tudo é sempre o saldo consolidado.
 */
export function accountBalances(data: FinData, ym: string) {
  const contas = data.accounts.filter((a) => a.kind === 'conta' && !a.archived_at)
  const upto = (d: string) => ymOf(d) <= ym
  const list = contas
    .map((a) => {
      const opened = !!a.opening_date && ymOf(a.opening_date) <= ym
      const mine = data.entries.filter(
        (e) =>
          e.account_id === a.id &&
          isDone(e.status) &&
          (!a.opening_date || e.entry_date >= a.opening_date) &&
          upto(e.entry_date),
      )
      const net = mine.reduce((acc, e) => acc + (e.kind === 'entrada' ? e.amount_cents : -e.amount_cents), 0)
      const funds = data.moves
        .filter(
          (m) => m.account_id === a.id && m.status === 'aplicado' && m.affects_cash && upto(m.move_date),
        )
        .reduce((acc, m) => acc + m.amount_cents, 0)
      return {
        account: a,
        balance: opened ? a.opening_balance_cents + net - funds : 0,
        tracked: !!a.opening_date,
      }
    })
    .filter((x) => x.tracked)
  return list
}

export const monthEntries = (data: FinData, ym: string) =>
  cashEntries(data).filter((e) => ymOf(e.entry_date) === ym)

/** Item de cartão contado no mês em que a fatura foi paga (o que vale é quando o dinheiro sai da conta). */
export type CostLine = FinEntry & {
  origin?: { purchasedOn: string; paymentId: string; invoiceYm: string }
}

const plain = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/**
 * Qual fatura um pagamento quitou. O cartão vem do nome na descrição (senão tenta todos) e a fatura é a de
 * vencimento mais próximo da data do pagamento. Valor igual ao da fatura vale mesmo sem o nome do cartão.
 */
function matchInvoice(cards: FinAccount[], byCard: Map<string, Map<string, FinEntry[]>>, p: FinEntry) {
  const d = plain(p.description)
  const named = cards.filter((c) => d.includes(plain(c.name)))
  let best: { card: FinAccount; ym: string; items: FinEntry[]; score: number } | null = null
  for (const card of named.length ? named : cards) {
    for (let k = -2; k <= 1; k++) {
      const ym = addMonths(ymOf(p.entry_date), k)
      const items = byCard.get(card.id)?.get(ym)
      if (!items?.length) continue
      const total = items.reduce((a, e) => a + e.amount_cents, 0)
      if (total <= 0) continue
      const gap = Math.abs(daysBetween(p.entry_date, invoiceDueDate(ym, card)))
      const exact = total === p.amount_cents
      if (!(exact ? gap <= 31 : named.length > 0 && gap <= 20)) continue
      const score = (exact ? 0 : 1000) + gap
      if (!best || score < best.score) best = { card, ym, items, score }
    }
  }
  return best
}

/** Reparte o valor pago entre os itens da fatura (exato quando bate; proporcional quando o pagamento difere). */
function allocate(items: FinEntry[], paid: number) {
  const total = items.reduce((a, e) => a + e.amount_cents, 0)
  if (total === paid) return items.map((e) => e.amount_cents)
  const shares = items.map((e) => Math.round((e.amount_cents * paid) / total))
  shares[shares.length - 1]! += paid - shares.reduce((a, c) => a + c, 0)
  return shares
}

/**
 * Custos do mês pelo caixa: o que saiu das contas. As saídas comuns entram como são; o pagamento de uma fatura
 * entra repartido pelas categorias dos itens dela (na data do pagamento). Pagamento sem fatura identificada
 * entra inteiro, como "Fatura sem detalhe". A soma é sempre igual às saídas do mês.
 */
export function costEntries(
  data: Pick<FinData, 'accounts' | 'entries' | 'categories'>,
  ym: string,
): CostLine[] {
  const settle = new Set(data.categories.filter((c) => c.settles_card).map((c) => c.id))
  const cards = data.accounts.filter((a) => a.kind === 'cartao')
  const cardIds = new Set(cards.map((c) => c.id))
  const byCard = new Map<string, Map<string, FinEntry[]>>()
  for (const e of data.entries) {
    if (e.kind !== 'saida' || !cardIds.has(e.account_id)) continue
    const card = cards.find((c) => c.id === e.account_id)!
    const inv = invoiceYm(e.entry_date, card.closing_day ?? 31)
    const m = byCard.get(card.id) ?? new Map<string, FinEntry[]>()
    m.set(inv, [...(m.get(inv) ?? []), e])
    byCard.set(card.id, m)
  }
  const out: CostLine[] = []
  for (const e of cashEntries(data)) {
    if (e.kind !== 'saida' || ymOf(e.entry_date) !== ym) continue
    if (!(e.category_id && settle.has(e.category_id))) {
      out.push(e)
      continue
    }
    const hit = matchInvoice(cards, byCard, e)
    if (!hit) {
      out.push(e)
      continue
    }
    const shares = allocate(hit.items, e.amount_cents)
    hit.items.forEach((item, i) => {
      if (shares[i] !== 0)
        out.push({
          ...item,
          amount_cents: shares[i]!,
          entry_date: e.entry_date,
          status: e.status,
          origin: { purchasedOn: item.entry_date, paymentId: e.id, invoiceYm: hit.ym },
        })
    })
  }
  return out
}
/** Rótulo de custo: compras pessoais do cartão ficam juntas; fatura sem itens identificados aparece à parte. */
export const costLabeler = (categories: FinCategory[]) => {
  const settle = new Set(categories.filter((c) => c.settles_card).map((c) => c.id))
  return (e: FinEntry) =>
    e.personal
      ? 'Pessoal (no cartão)'
      : e.category_id && settle.has(e.category_id)
        ? 'Fatura sem detalhe'
        : null
}

/** Soma por categoria (maiores primeiro) — "Entradas por segmento" e "Distribuição de custos". */
export function byCategory(
  entries: FinEntry[],
  categories: FinCategory[],
  kind: EntryKind,
  limit = 6,
  labelOf?: (e: FinEntry) => string | null,
) {
  const names = new Map(categories.map((c) => [c.id, c.name]))
  const map = new Map<string, number>()
  for (const e of entries) {
    if (e.kind !== kind) continue
    const label = labelOf?.(e) || (e.category_id && names.get(e.category_id)) || 'Sem categoria'
    map.set(label, (map.get(label) ?? 0) + e.amount_cents)
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([label, cents]) => ({ label, cents }))
}

/** Aporte de capital nas entradas: dinheiro de fora da empresa (total, e quanto ainda não foi recebido). */
export function aporteOf(entries: FinEntry[], categories: FinCategory[]) {
  const ids = new Set(categories.filter((c) => c.is_aporte).map((c) => c.id))
  const list = entries.filter((e) => e.kind === 'entrada' && e.category_id && ids.has(e.category_id))
  return {
    total: list.reduce((a, e) => a + e.amount_cents, 0),
    pending: list.filter((e) => !isDone(e.status)).reduce((a, e) => a + e.amount_cents, 0),
    count: list.length,
  }
}

export type Slice = {
  label: string
  cents: number
  pct: number
  warn?: boolean
  /** Só na fatia "Outras (N)": o que ficou agrupado nela. */ rest?: Slice[]
}
/** Fatias de uma distribuição: as maiores categorias e o resto agrupado, com o % de cada uma sobre o total. */
export function shareSlices(
  entries: FinEntry[],
  categories: FinCategory[],
  kind: EntryKind,
  opts: { max?: number; labelOf?: (e: FinEntry) => string | null; warnIds?: Set<string> } = {},
): { slices: Slice[]; total: number } {
  const all = byCategory(entries, categories, kind, Infinity, opts.labelOf).filter((r) => r.cents > 0)
  const total = all.reduce((a, r) => a + r.cents, 0)
  const names = new Map(categories.filter((c) => c.kind === kind).map((c) => [c.name, c.id]))
  const max = opts.max ?? 6
  // Fatias abaixo de 1% não aparecem sozinhas: vão para "Outras".
  const head = all.slice(0, all.length > max ? max - 1 : max).filter((r) => total && r.cents / total >= 0.01)
  const rest = all.filter((r) => !head.includes(r))
  const slices: Slice[] = head.map((r) => ({
    label: r.label,
    cents: r.cents,
    pct: total ? (r.cents / total) * 100 : 0,
    warn: !!opts.warnIds?.has(names.get(r.label) ?? ''),
  }))
  if (rest.length) {
    const cents = rest.reduce((a, r) => a + r.cents, 0)
    const pctOf = (c: number) => (total ? (c / total) * 100 : 0)
    slices.push({
      label: rest.length === 1 ? rest[0]!.label : `Outras (${rest.length})`,
      cents,
      pct: pctOf(cents),
      rest:
        rest.length > 1
          ? rest.map((r) => ({ label: r.label, cents: r.cents, pct: pctOf(r.cents) }))
          : undefined,
    })
  }
  return { slices, total }
}

/** Faturamento = entradas cuja categoria conta como receita (aporte, reembolso e rendimento ficam de fora). */
export function revenueOf(entries: FinEntry[], categories: FinCategory[]) {
  const no = new Set(categories.filter((c) => !c.counts_revenue).map((c) => c.id))
  return entries
    .filter((e) => e.kind === 'entrada' && !(e.category_id && no.has(e.category_id)))
    .reduce((a, e) => a + e.amount_cents, 0)
}

/** Saldo guardado em cada fundo: só o que foi enviado (aplicado − resgatado). */
export function fundBalances(data: Pick<FinData, 'funds' | 'moves'>) {
  const bal = new Map<string, number>()
  for (const m of data.moves)
    if (m.status === 'aplicado') bal.set(m.fund_id, (bal.get(m.fund_id) ?? 0) + m.amount_cents)
  return bal
}

/** Resgates programados por fundo (valor positivo = quanto vai voltar para a conta). */
export function fundScheduled(data: Pick<FinData, 'moves'>) {
  const bal = new Map<string, number>()
  for (const m of data.moves)
    if (m.status === 'programado') bal.set(m.fund_id, (bal.get(m.fund_id) ?? 0) - m.amount_cents)
  return bal
}

/** Separado mas ainda na conta, por fundo ("a enviar para a caixinha"). */
export function fundReserved(data: Pick<FinData, 'moves'>) {
  const bal = new Map<string, number>()
  for (const m of data.moves)
    if (m.status === 'reservado') bal.set(m.fund_id, (bal.get(m.fund_id) ?? 0) + m.amount_cents)
  return bal
}

export type SplitLine = {
  key: string
  fund_id: string
  label: string
  rule: string
  amount_cents: number
  extra?: boolean
}

/** Valor que a regra do fundo pede para uma entrada: percentual e/ou fixo. */
export function ruleAmount(fund: Pick<FinFund, 'percent_bps' | 'fixed_cents'>, baseCents: number) {
  return Math.round(((fund.percent_bps ?? 0) * baseCents) / 10000) + (fund.fixed_cents ?? 0)
}

export function ruleLabel(fund: Pick<FinFund, 'percent_bps' | 'fixed_cents'>) {
  const parts: string[] = []
  if (fund.percent_bps) parts.push(`${String(fund.percent_bps / 100).replace('.', ',')}%`)
  if (fund.fixed_cents) parts.push(brl(fund.fixed_cents))
  return parts.join(' + ')
}

/** Proposta de separação de uma entrada: uma linha por fundo ativo que tenha regra. */
export function suggestSplit(baseCents: number, funds: FinFund[]): SplitLine[] {
  return funds
    .filter((f) => !f.archived_at && (f.percent_bps || f.fixed_cents))
    .map((f) => ({
      key: `fund:${f.id}`,
      fund_id: f.id,
      label: f.name,
      rule: ruleLabel(f),
      amount_cents: ruleAmount(f, baseCents),
    }))
    .filter((l) => l.amount_cents > 0)
}

/** Separações já gravadas para uma entrada. */
export const entryMoves = (data: Pick<FinData, 'moves'>, entryId: string) =>
  data.moves.filter((m) => m.entry_id === entryId)

export type FundClosingRow = {
  fund: FinFund
  /** Reservado em vendas do mês (ainda na conta ou já enviado). */
  separated: number
  /** Enviado à caixinha no mês. */
  sent: number
  /** Resgatado no mês (positivo). */
  redeemed: number
  /** Saldo guardado ao fim do mês. */
  balance: number
  /** Reservado e ainda não enviado, até o fim do mês. */
  toSend: number
}

/** Fechamento do mês por fundo: o que foi separado, enviado, resgatado e quanto sobrou. */
export function fundClosing(data: Pick<FinData, 'funds' | 'moves'>, ym: string): FundClosingRow[] {
  return data.funds
    .filter((f) => !f.archived_at || data.moves.some((m) => m.fund_id === f.id))
    .map((fund) => {
      const mine = data.moves.filter((m) => m.fund_id === fund.id)
      const upto = (m: FinFundMove) => ymOf(m.move_date) <= ym
      const inMonth = (m: FinFundMove) => ymOf(m.move_date) === ym
      const sum = (list: FinFundMove[]) => list.reduce((a, m) => a + m.amount_cents, 0)
      return {
        fund,
        separated: sum(mine.filter((m) => m.entry_id && m.amount_cents > 0 && inMonth(m))),
        sent: sum(
          mine.filter(
            (m) => m.status === 'aplicado' && m.kind === 'movimento' && m.amount_cents > 0 && inMonth(m),
          ),
        ),
        redeemed: -sum(
          mine.filter(
            (m) => m.status === 'aplicado' && m.kind === 'movimento' && m.amount_cents < 0 && inMonth(m),
          ),
        ),
        balance: sum(mine.filter((m) => m.status === 'aplicado' && upto(m))),
        toSend: sum(mine.filter((m) => m.status === 'reservado' && upto(m))),
      }
    })
    .filter((r) => !r.fund.archived_at || r.separated || r.sent || r.redeemed || r.balance || r.toSend)
}

/** Mês da fatura de um item de cartão: compras depois do dia de fechamento caem na fatura seguinte. */
export function invoiceYm(date: string, closingDay: number) {
  const ym = ymOf(date)
  const close = Math.min(closingDay, daysInMonth(ym))
  return Number(date.slice(8, 10)) > close ? addMonths(ym, 1) : ym
}
export function invoiceDueDate(ym: string, card: Pick<FinAccount, 'closing_day' | 'due_day'>) {
  const dueYm = (card.due_day ?? 1) < (card.closing_day ?? 1) ? addMonths(ym, 1) : ym
  return `${dueYm}-${String(Math.min(card.due_day ?? 1, daysInMonth(dueYm))).padStart(2, '0')}`
}
export function cardInvoice(data: Pick<FinData, 'entries'>, card: FinAccount, ym: string) {
  return data.entries.filter(
    (e) => e.account_id === card.id && invoiceYm(e.entry_date, card.closing_day ?? 31) === ym,
  )
}

export function isOverdue(e: Pick<FinEntry, 'status' | 'entry_date'>, today = todayIso()) {
  return !isDone(e.status) && e.entry_date < today
}

// ---------------------------------------------------------------- repetição / parcelas

export type RepeatMode = 'each' | 'split'
export function expandRepeat(base: EntryInput, count: number, mode: RepeatMode): EntryInput[] {
  if (count <= 1) return [base]
  const share = mode === 'split' ? Math.floor(base.amount_cents / count) : base.amount_cents
  const rest = mode === 'split' ? base.amount_cents - share * count : 0
  const { id: _id, ...fields } = base
  return Array.from({ length: count }, (_, i) => ({
    ...fields,
    description: `${base.description} (${i + 1}/${count})`,
    amount_cents: share + (i === 0 ? rest : 0),
    entry_date: addMonthsToDate(base.entry_date, i),
    installment_no: i + 1,
    installments_total: count,
    status: i === 0 ? base.status : base.kind === 'entrada' ? 'a_receber' : 'programado',
  }))
}

// ---------------------------------------------------------------- escrita

export type EntryInput = Omit<FinEntry, 'id' | 'source_kind' | 'source_ref'> & {
  id?: string
  source_kind?: string | null
  source_ref?: string | null
}

export type DuePayment = {
  id: string
  description: string
  amount_cents: number
  entry_date: string
  status: EntryStatus
  category: string | null
  account: string
}

export type PaidPayment = { id: string; description: string; amount_cents: number; entry_date: string }

export type ReceivedSummary = { total_cents: number; count: number; in_review: number }

/** Cores discretas para identificar cartões. */
export const CARD_PALETTE = [
  '#7c4dbd',
  '#c0392b',
  '#1f6fb2',
  '#d9731e',
  '#2e7d5b',
  '#b8860b',
  '#c2557f',
  '#5b6b7a',
]
const BRAND_COLOR: [RegExp, string][] = [
  [/nubank|\bnu\b/i, '#7c4dbd'],
  [/santander/i, '#c0392b'],
  [/porto/i, '#1f6fb2'],
  [/ita[úu]/i, '#d9731e'],
  [/bradesco/i, '#c2557f'],
  [/inter\b/i, '#d9731e'],
  [/c6/i, '#5b6b7a'],
]
/** Cor do cartão: a escolhida, senão uma sugerida pelo banco no nome, senão a próxima da paleta. */
export function cardColor(
  card: Pick<FinAccount, 'id' | 'name' | 'color'>,
  cards: Pick<FinAccount, 'id'>[] = [],
) {
  if (card.color) return card.color
  const brand = BRAND_COLOR.find(([re]) => re.test(card.name))
  if (brand) return brand[1]
  const i = cards.findIndex((c) => c.id === card.id)
  return CARD_PALETTE[(i < 0 ? 0 : i) % CARD_PALETTE.length] ?? '#5b6b7a'
}

export type AccountInput = Omit<FinAccount, 'id' | 'position' | 'archived_at'> & { id?: string }
export type FundInput = {
  id?: string
  name: string
  code: string
  target_cents: number
  rule_text: string
  percent_bps: number | null
  fixed_cents: number | null
}
/** Um recebimento da lista única de Pagamentos (função payment_movements), ainda sem lançamento aqui. */
export type SystemReceipt = {
  /** 'inscricao:<id>' · 'cobranca:<id>' · 'selecao:<id>' · 'permuta:<id do produto>' — vira a origem do lançamento (source_ref). */
  key: string
  label: string
  person: string | null
  paid_on: string
  method: 'pix' | 'cartao' | 'manual' | 'voucher' | 'permuta' | null
  /** Parcelas previstas na venda (o cliente pode ter escolhido outro número na hora de pagar). */
  installments: number
  provider: string | null
  /** Valor da venda (o que a empresa cobrou). */
  amount_cents: number
  fees: number[] | null
  link_installments: { n: number; total_cents: number; per_cents: number }[] | null
}

/** O que a pessoa decide ao importar um pagamento de cartão: entrar tudo de uma vez ou em parcelas mensais, e o valor. */
export type ReceiptChoice = { mode: 'total' | 'parcelado'; n: number; net_cents: number }

export const isCardReceipt = (r: Pick<SystemReceipt, 'method'>) => r.method === 'cartao'
/** Permuta: o contrato foi quitado em produtos. Vira faturamento + pró-labore em produtos, sem mexer no caixa. */
export const isBarterReceipt = (r: Pick<SystemReceipt, 'method'>) => r.method === 'permuta'
/** Categoria de saída que parece ser a do pró-labore (nome com "pró-labore"), para sugerir na importação de permuta. */
export const guessProLaboreCategory = (categories: FinCategory[]) =>
  categories.find(
    (c) => c.kind === 'saida' && !c.archived_at && !c.settles_card && /pr[oó].?labore/i.test(c.name),
  )?.id ?? ''

/**
 * Quanto entra no caixa por um pagamento de cartão em `n` parcelas. Com a taxa do provedor cadastrada (Pagamentos →
 * Provedores), desconta a taxa do que o cliente paga nesse parcelamento — se o juros foi repassado ao cliente, o
 * líquido volta a ser ≈ o valor da venda. Sem taxa cadastrada não dá para saber: sugere o valor da venda e avisa.
 */
export function estimateNet(
  r: SystemReceipt,
  n: number,
): { net_cents: number; fee_pct: number | null; charged_cents: number } {
  const fee = r.fees?.[Math.max(1, n) - 1] ?? 0
  const charged = r.link_installments?.find((i) => i.n === n)?.total_cents ?? r.amount_cents
  if (!(fee > 0)) return { net_cents: r.amount_cents, fee_pct: null, charged_cents: charged }
  return { net_cents: Math.round(charged * (1 - fee / 100)), fee_pct: fee, charged_cents: charged }
}
export function defaultChoice(r: SystemReceipt): ReceiptChoice {
  const n = Math.max(1, r.installments)
  return { mode: 'total', n, net_cents: isCardReceipt(r) ? estimateNet(r, n).net_cents : r.amount_cents }
}

/** Produto de permuta ainda sem data de recebimento: não entra em Finanças até a data ser marcada em Pagamentos → Permutas. */
export type WaitingBarterProduct = { key: string; label: string; amount_cents: number }
const METHOD_TEXT: Record<string, string> = {
  pix: 'PIX à vista',
  cartao: 'Cartão (link de pagamento)',
  manual: 'Manual',
  permuta: 'Permuta (produtos)',
}

/** Linhas de lançamento de um recebimento: uma entrada, ou uma por parcela de cartão (mês a mês, a partir de 30 dias). */
type ReceiptRow = {
  kind: 'entrada' | 'saida'
  category_id: string
  account_id: string
  payment_method: string
  personal: boolean
  source_kind: string
  description: string
  amount_cents: number
  entry_date: string
  status: 'recebido' | 'a_receber' | 'pago'
  notes: string | null
  source_ref: string
  installment_no: number | null
  installments_total: number | null
}
export function receiptEntryRows(
  r: SystemReceipt,
  c: ReceiptChoice,
  accountId: string,
  categoryId: string,
  today = todayIso(),
  proLaboreCategoryId = '',
): ReceiptRow[] {
  if (isBarterReceipt(r)) {
    // Dois lançamentos de mesmo valor e mesmo dia na mesma conta: a venda (entra no faturamento) e o pró-labore em produtos
    // (o que a dona recebeu no lugar do dinheiro). O saldo do caixa não muda; o faturamento e o pró-labore, sim.
    if (!proLaboreCategoryId) throw new Error('Escolha a categoria de saída do pró-labore em produtos.')
    const common = {
      account_id: accountId,
      payment_method: METHOD_TEXT.permuta ?? 'Permuta (produtos)',
      personal: false,
      source_kind: 'pagamento',
      amount_cents: r.amount_cents,
      entry_date: r.paid_on,
      installment_no: null,
      installments_total: null,
    }
    return [
      {
        ...common,
        kind: 'entrada',
        category_id: categoryId,
        description: r.label,
        status: 'recebido',
        notes:
          'Contrato quitado por permuta: o valor entrou em produtos, não em dinheiro (há uma saída igual de pró-labore em produtos).',
        source_ref: r.key,
      },
      {
        ...common,
        kind: 'saida',
        category_id: proLaboreCategoryId,
        description: `Pró-labore em produtos — ${r.label}`,
        status: 'pago',
        notes: 'Produtos recebidos por permuta. Compensa a entrada da mesma permuta: não mexe no caixa.',
        source_ref: `${r.key}#pl`,
      },
    ]
  }
  const card = isCardReceipt(r)
  const total = card ? c.net_cents : r.amount_cents
  const base = {
    kind: 'entrada' as const,
    category_id: categoryId,
    account_id: accountId,
    payment_method: METHOD_TEXT[r.method ?? ''] ?? 'PIX à vista',
    personal: false,
    source_kind: 'pagamento',
  }
  const fee =
    card && total !== r.amount_cents
      ? ` Venda de ${brl(r.amount_cents)}; recebido ${brl(total)} (taxas e ajustes ${brl(r.amount_cents - total)}).`
      : ''
  if (!card || c.mode === 'total' || c.n <= 1) {
    return [
      {
        ...base,
        description: r.label,
        amount_cents: total,
        entry_date: r.paid_on,
        status: 'recebido' as const,
        notes: fee.trim() || null,
        source_ref: r.key,
        installment_no: null,
        installments_total: null,
      },
    ]
  }
  const share = Math.floor(total / c.n)
  const rest = total - share * c.n
  return Array.from({ length: c.n }, (_, i) => {
    const date = addMonthsToDate(r.paid_on, i + 1)
    return {
      ...base,
      description: `${r.label} (${i + 1}/${c.n})`,
      amount_cents: share + (i === 0 ? rest : 0),
      entry_date: date,
      status: (date <= today ? 'recebido' : 'a_receber') as 'recebido' | 'a_receber',
      notes:
        i === 0
          ? `Cartão em ${c.n}x; parcelas caem de mês em mês, a primeira 30 dias após o pagamento.${fee}`
          : null,
      source_ref: i === 0 ? r.key : `${r.key}#${i + 1}`,
      installment_no: i + 1,
      installments_total: c.n,
    }
  })
}

export type ParsedLine = { posted_on: string; description: string; amount_cents: number; fingerprint: string }

/** O que o sistema sugeriu para a linha (histórico ou IA): vira feedback quando o usuário decide. */
export type Suggested = {
  source: 'regra' | 'ia'
  action: 'criar' | 'ignorar' | 'casar'
  categoryId: string | null
}
export type Approval = { suggested?: Suggested } & (
  | { line: StatementLine; kind: 'match'; entry: FinEntry }
  | { line: StatementLine; kind: 'create'; categoryId: string; title: string; note?: string }
  | { line: StatementLine; kind: 'ignore' }
)
/** Tudo o que é preciso para desfazer uma aprovação (em lote ou não). */
export type ApprovalUndo = {
  lineIds: string[]
  created: string[]
  matched: { id: string; status: EntryStatus; account_id: string }[]
}
