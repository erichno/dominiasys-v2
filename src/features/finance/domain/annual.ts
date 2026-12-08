// Balanço do ano: tudo o que entrou e saiu do caixa no ano, mês a mês, com filtros e grupos de análise.
// Mesmas regras da Visão geral: regime de caixa (o que entrou/saiu das contas); fatura de cartão repartida
// pelas categorias dos itens (costEntries); aporte, reembolso e rendimento não contam como faturamento.
import {
  cashEntries,
  costEntries,
  costLabeler,
  dateBr,
  isDone,
  mkYm,
  ymOf,
  type EntryKind,
  type FinCategory,
  type FinData,
  type FinEntry,
} from './finance'

export type FinGroup = {
  id: string
  name: string
  kind: EntryKind
  category_ids: string[]
  keywords: string[]
  position: number
}

/** Uma linha do ano: entrada, saída comum ou item de cartão na data em que a fatura foi paga. */
export type AnnualLine = {
  id: string
  entryId: string
  kind: EntryKind
  date: string
  ym: string
  month: number
  cents: number
  categoryId: string | null
  /** Rótulo da linha: nome da categoria, "Pessoal (no cartão)", "Fatura sem detalhe" ou "Sem categoria". */
  label: string
  description: string
  accountId: string
  done: boolean
  personal: boolean
  /** Conta como faturamento (entrada de categoria que conta receita). */
  revenue: boolean
  /** 1ª parcela ou à vista: conta como uma venda. */
  sale: boolean
  /** Entrada de categoria de venda extra: venda avulsa, não é contrato. */
  extra: boolean
  /** Como a entrada conta nos contratos (só entradas). */
  role: ContractRole | null
  /** Por que foi classificada assim (aparece na lista de conferência). */
  roleWhy: string
  fromCard: boolean
}

export const plain = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/** novo = contrato fechado agora · parcela = dinheiro de contrato fechado antes · extra = venda extra · outra = não é contrato. */
export type ContractRole = 'novo' | 'parcela' | 'extra' | 'outra'
export const ROLE_LABEL: Record<ContractRole, string> = {
  novo: 'Contrato novo',
  parcela: 'Parcela de contrato anterior',
  extra: 'Venda extra',
  outra: 'Outra entrada',
}

/** Chave do "mesmo cliente e segmento": descrição sem acento e sem o sufixo "(2/6)", mais a categoria. */
const clientKey = (e: Pick<FinEntry, 'description' | 'category_id'>) =>
  `${e.category_id ?? ''}|${plain(e.description)
    .replace(/\s*\(\d+\/\d+\)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()}`

/**
 * Como uma entrada conta nos contratos fechados. Ordem das regras (a primeira que vale decide):
 *  1. não é receita (aporte, reembolso, rendimento) → outra;  2. categoria de venda extra → extra;
 *  3. correção manual no lançamento (`contract_role`);
 *  4. o texto diz que é venda extra ("venda extra", "horas extras", "módulo extra", "foto extra") → extra:
 *     extra é extensão de um contrato, nunca contrato novo, mesmo lançada num segmento (cargas de planilha fazem isso);
 *  5. campo de parcela maior que 1 → parcela;
 *  6. forma de pagamento "parcelado" e já existe lançamento anterior do mesmo cliente e segmento → parcela;
 *  7. devolução/reembolso/estorno na categoria "Outros" → outra;  8. senão → contrato novo.
 */
const EXTRA_TEXT =
  /servico:\s*(foto|video)s?\s+extras?|\b(foto|video|venda|hora|modulo|servico)s?\s+extras?\b|\bextras?\s+(de\s+)?(foto|video|hora|modulo)s?\b/
const looksLikeExtra = (e: Pick<FinEntry, 'description' | 'notes'>) =>
  EXTRA_TEXT.test(plain(`${e.notes ?? ''} | ${e.description}`))

export function classifyIncome(
  e: FinEntry,
  ctx: { revenue: boolean; extra: boolean; categoryName: string | null; firstSeen: Map<string, string> },
): { role: ContractRole; why: string } {
  if (!ctx.revenue)
    return { role: 'outra', why: 'A categoria não conta como receita (aporte, reembolso, rendimento).' }
  if (ctx.extra) return { role: 'extra', why: 'Categoria marcada como venda extra.' }
  if (e.contract_role) return { role: e.contract_role, why: 'Marcado por você no lançamento.' }
  if (looksLikeExtra(e))
    return {
      role: 'extra',
      why: 'O lançamento diz que é venda extra (extensão do contrato, não contrato novo).',
    }
  if ((e.installment_no ?? 1) > 1)
    return {
      role: 'parcela',
      why: `Parcela ${e.installment_no}${e.installments_total ? `/${e.installments_total}` : ''}.`,
    }
  const first = ctx.firstSeen.get(clientKey(e))
  if (/parcelad/i.test(e.payment_method ?? '') && first && first < e.entry_date)
    return {
      role: 'parcela',
      why: `Pagamento parcelado e o mesmo cliente já tinha lançamento em ${dateBr(first)}.`,
    }
  if (
    ctx.categoryName &&
    plain(ctx.categoryName).trim() === 'outros' &&
    /devolu|reembols|estorn/.test(plain(e.description))
  )
    return { role: 'outra', why: 'Devolução ou reembolso na categoria Outros.' }
  return {
    role: 'novo',
    why:
      e.installment_no === 1 && (e.installments_total ?? 1) > 1
        ? `1ª parcela de ${e.installments_total}.`
        : 'À vista, ou primeira cobrança deste cliente neste segmento.',
  }
}

/** Linhas do ano. `realized`: só o que já foi recebido/pago; senão inclui a receber e a pagar. */
export function annualLines(
  data: FinData,
  year: number,
  opts: { realized: boolean; onlyIncome?: boolean },
): AnnualLine[] {
  const names = new Map(data.categories.map((c) => [c.id, c.name]))
  const noRevenue = new Set(data.categories.filter((c) => !c.counts_revenue).map((c) => c.id))
  const extras = new Set(data.categories.filter((c) => c.is_extra).map((c) => c.id))
  // Primeira data em que cada cliente+segmento aparece (todos os anos): sem ela não dá para saber se um pagamento parcelado é continuação.
  const firstSeen = new Map<string, string>()
  for (const e of cashEntries(data)) {
    if (e.kind !== 'entrada') continue
    const k = clientKey(e)
    const cur = firstSeen.get(k)
    if (!cur || e.entry_date < cur) firstSeen.set(k, e.entry_date)
  }
  const special = costLabeler(data.categories)
  const out: AnnualLine[] = []
  const push = (e: FinEntry & { origin?: unknown }, key: string) => {
    if (opts.realized && !isDone(e.status)) return
    const label = special(e) ?? (e.category_id ? names.get(e.category_id) : null) ?? 'Sem categoria'
    const isIn = e.kind === 'entrada'
    const revenue = isIn && !(e.category_id && noRevenue.has(e.category_id))
    const extra = isIn && !!e.category_id && extras.has(e.category_id)
    const cls = isIn
      ? classifyIncome(e, {
          revenue,
          extra,
          categoryName: e.category_id ? (names.get(e.category_id) ?? null) : null,
          firstSeen,
        })
      : null
    out.push({
      id: key,
      entryId: e.id,
      kind: e.kind,
      date: e.entry_date,
      ym: ymOf(e.entry_date),
      month: Number(e.entry_date.slice(5, 7)) - 1,
      cents: e.amount_cents,
      categoryId: e.category_id,
      label,
      description: e.description,
      accountId: e.account_id,
      done: isDone(e.status),
      personal: e.personal,
      revenue,
      sale: isIn && cls!.role !== 'parcela',
      extra,
      role: cls?.role ?? null,
      roleWhy: cls?.why ?? '',
      fromCard: !!e.origin,
    })
  }
  const prefix = `${year}-`
  cashEntries(data).forEach((e, i) => {
    if (e.kind === 'entrada' && e.entry_date.startsWith(prefix)) push(e, `in:${e.id}:${i}`)
  })
  if (!opts.onlyIncome)
    for (let m = 0; m < 12; m++)
      costEntries(data, mkYm(year, m)).forEach((e, i) => push(e, `out:${m}:${e.id}:${i}`))
  return out.sort((a, b) => a.date.localeCompare(b.date))
}

/** A linha pertence ao grupo? Categoria do grupo e, se houver palavras, alguma delas na descrição. */
export function inGroup(l: AnnualLine, g: FinGroup): boolean {
  if (l.kind !== g.kind) return false
  if (g.category_ids.length && !(l.categoryId && g.category_ids.includes(l.categoryId))) return false
  if (!g.keywords.length) return g.category_ids.length > 0
  const d = plain(l.description)
  return g.keywords.some((k) => k.trim() && d.includes(plain(k.trim())))
}

export type AnnualFilter = {
  kind: EntryKind | 'todos'
  categoryIds: string[]
  groupIds: string[]
  accountIds: string[]
  text: string
  fromMonth: number
  toMonth: number
}
export const emptyFilter = (): AnnualFilter => ({
  kind: 'todos',
  categoryIds: [],
  groupIds: [],
  accountIds: [],
  text: '',
  fromMonth: 0,
  toMonth: 11,
})
export const filterActive = (f: AnnualFilter) =>
  f.kind !== 'todos' ||
  f.categoryIds.length > 0 ||
  f.groupIds.length > 0 ||
  f.accountIds.length > 0 ||
  f.text.trim() !== ''

/** Aplica o filtro. Categorias e grupos somam (qualquer um vale); conta, texto e meses restringem. */
export function applyFilter(lines: AnnualLine[], f: AnnualFilter, groups: FinGroup[]): AnnualLine[] {
  const gs = groups.filter((g) => f.groupIds.includes(g.id))
  const words = plain(f.text).split(/\s+/).filter(Boolean)
  return lines.filter((l) => {
    if (l.month < f.fromMonth || l.month > f.toMonth) return false
    if (f.kind !== 'todos' && l.kind !== f.kind) return false
    if (f.accountIds.length && !f.accountIds.includes(l.accountId)) return false
    if (f.categoryIds.length || gs.length) {
      const byCat = !!l.categoryId && f.categoryIds.includes(l.categoryId)
      if (!byCat && !gs.some((g) => inGroup(l, g))) return false
    }
    if (words.length) {
      const hay = plain(`${l.description} ${l.label}`)
      if (!words.every((w) => hay.includes(w))) return false
    }
    return true
  })
}

const sum = (ls: AnnualLine[]) => ls.reduce((a, l) => a + l.cents, 0)
export const byMonth = (ls: AnnualLine[]) =>
  Array.from({ length: 12 }, (_, m) => sum(ls.filter((l) => l.month === m)))

export type Totals = {
  revenue: number
  otherIncome: number
  costs: number
  result: number
  margin: number | null
  personal: number
}

/** Totais do recorte: faturamento, outras entradas, custos, resultado (faturamento − custos) e margem. */
export function totals(ls: AnnualLine[]): Totals {
  const revenue = sum(ls.filter((l) => l.revenue))
  const otherIncome = sum(ls.filter((l) => l.kind === 'entrada' && !l.revenue))
  const costs = sum(ls.filter((l) => l.kind === 'saida'))
  const result = revenue - costs
  return {
    revenue,
    otherIncome,
    costs,
    result,
    margin: revenue ? result / revenue : null,
    personal: sum(ls.filter((l) => l.kind === 'saida' && l.personal)),
  }
}

/** Resumo de uma seleção (a resposta para "quanto/quantos"). */
export function selectionSummary(ls: AnnualLine[], months: number) {
  const total = sum(ls)
  const sales = ls.filter((l) => l.sale).length
  const activeMonths = new Set(ls.map((l) => l.month)).size
  return {
    total,
    count: ls.length,
    sales,
    avgMonth: Math.round(total / Math.max(1, months)),
    avgTicket: sales ? Math.round(sum(ls.filter((l) => l.kind === 'entrada')) / sales) : null,
    activeMonths,
    byMonth: byMonth(ls),
  }
}

// ------------------------------------------------------------------ contratos fechados

export type SegmentSales = { label: string; count: number; cents: number }
/**
 * Das entradas do período, o que é contrato fechado e o que é outra coisa. As quatro partes somam o total de
 * entradas, para o número bater com a Visão geral:
 * Cada entrada tem um papel (`classifyIncome`, com correção manual no lançamento):
 *  - contratos (novo): à vista ou 1ª parcela — cada uma é UM contrato fechado no mês; o valor é o que entrou, não o
 *    total de um contrato parcelado;
 *  - parcelas: dinheiro de contrato fechado em meses anteriores (parcela 2+, ou pagamento parcelado de cliente que já tinha lançamento);
 *  - extras: vendas extras (categoria marcada como extra);
 *  - other: o que não é contrato (aporte, reembolso, rendimento, devolução).
 */
export type SalesBreakdown = {
  contracts: { count: number; cents: number; pendingCents: number; bySegment: SegmentSales[] }
  installments: { count: number; cents: number }
  extras: { count: number; cents: number; pendingCents: number }
  other: { count: number; cents: number }
  total: number
}

export function salesBreakdown(ls: AnnualLine[]): SalesBreakdown {
  const incomes = ls.filter((l) => l.kind === 'entrada')
  const add = (list: AnnualLine[]) => list.reduce((a, l) => a + l.cents, 0)
  const extras = incomes.filter((l) => l.role === 'extra')
  const contracts = incomes.filter((l) => l.role === 'novo')
  const installments = incomes.filter((l) => l.role === 'parcela')
  const other = incomes.filter((l) => l.role === 'outra')
  const seg = new Map<string, SegmentSales>()
  for (const l of contracts) {
    const cur = seg.get(l.label) ?? { label: l.label, count: 0, cents: 0 }
    seg.set(l.label, { label: l.label, count: cur.count + 1, cents: cur.cents + l.cents })
  }
  return {
    contracts: {
      count: contracts.length,
      cents: add(contracts),
      pendingCents: add(contracts.filter((l) => !l.done)),
      bySegment: [...seg.values()].sort(
        (a, b) => b.count - a.count || b.cents - a.cents || a.label.localeCompare(b.label, 'pt-BR'),
      ),
    },
    installments: { count: installments.length, cents: add(installments) },
    extras: { count: extras.length, cents: add(extras), pendingCents: add(extras.filter((l) => !l.done)) },
    other: { count: other.length, cents: add(other) },
    total: add(incomes),
  }
}

/** Contratos fechados mês a mês (12 posições), para a tabela do Balanço do ano. */
export function salesByMonth(ls: AnnualLine[]): SalesBreakdown[] {
  return Array.from({ length: 12 }, (_, m) => salesBreakdown(ls.filter((l) => l.month === m)))
}

export type MatrixRow = {
  key: string
  label: string
  months: number[]
  total: number
  level: 'item' | 'subtotal' | 'total'
  kind: EntryKind | 'resultado'
  share: number | null
  groupId?: string
  categoryLabel?: string
}

/**
 * Demonstrativo do ano (mês a mês): entradas que contam como faturamento por categoria, outras entradas,
 * custos por grupo (cada lançamento entra no 1º grupo que o aceita) e o que sobra por categoria, resultado.
 * `share` = % do faturamento do ano.
 */
export function annualMatrix(ls: AnnualLine[], groups: FinGroup[]): MatrixRow[] {
  const revenueTotal = sum(ls.filter((l) => l.revenue))
  const share = (v: number) => (revenueTotal ? v / revenueTotal : null)
  const row = (
    key: string,
    label: string,
    list: AnnualLine[],
    level: MatrixRow['level'],
    kind: MatrixRow['kind'],
    extra: Partial<MatrixRow> = {},
  ): MatrixRow => {
    const months = byMonth(list)
    const total = months.reduce((a, b) => a + b, 0)
    return { key, label, months, total, level, kind, share: share(total), ...extra }
  }
  const byLabel = (list: AnnualLine[]) => {
    const m = new Map<string, AnnualLine[]>()
    for (const l of list) m.set(l.label, [...(m.get(l.label) ?? []), l])
    return [...m.entries()].sort((a, b) => sum(b[1]) - sum(a[1]))
  }
  const rows: MatrixRow[] = []
  const rev = ls.filter((l) => l.revenue)
  for (const [label, list] of byLabel(rev))
    rows.push(row(`in:${label}`, label, list, 'item', 'entrada', { categoryLabel: label }))
  rows.push(row('revenue', 'Faturamento', rev, 'subtotal', 'entrada'))
  const other = ls.filter((l) => l.kind === 'entrada' && !l.revenue)
  if (other.length) {
    for (const [label, list] of byLabel(other))
      rows.push(row(`oi:${label}`, label, list, 'item', 'entrada', { categoryLabel: label }))
    rows.push(row('other', 'Outras entradas (aporte, reembolso, rendimento)', other, 'subtotal', 'entrada'))
  }
  const costs = ls.filter((l) => l.kind === 'saida')
  const taken = new Set<string>()
  for (const g of groups.filter((g) => g.kind === 'saida').sort((a, b) => a.position - b.position)) {
    const list = costs.filter((l) => !taken.has(l.id) && inGroup(l, g))
    if (!list.length) continue
    list.forEach((l) => taken.add(l.id))
    rows.push(row(`g:${g.id}`, g.name, list, 'item', 'saida', { groupId: g.id }))
  }
  for (const [label, list] of byLabel(costs.filter((l) => !taken.has(l.id))))
    rows.push(row(`out:${label}`, label, list, 'item', 'saida', { categoryLabel: label }))
  rows.push(row('costs', 'Custos', costs, 'subtotal', 'saida'))
  const result = byMonth(rev).map((v, i) => v - byMonth(costs)[i]!)
  rows.push({
    key: 'result',
    label: 'Resultado (faturamento − custos)',
    months: result,
    total: result.reduce((a, b) => a + b, 0),
    level: 'total',
    kind: 'resultado',
    share: share(result.reduce((a, b) => a + b, 0)),
  })
  return rows
}

// ------------------------------------------------------------------ IA

/**
 * O que vai para a IA: só números agregados (por mês e por categoria/grupo), sem descrições de entradas
 * (podem ter nome de cliente). Das saídas vão as 15 maiores descrições (fornecedores) para dar contexto.
 */
export function insightsPayload(
  year: number,
  ls: AnnualLine[],
  prev: AnnualLine[] | null,
  groups: FinGroup[],
  categories: FinCategory[],
  months: number,
) {
  const t = totals(ls)
  const matrix = annualMatrix(ls, groups)
  const items = matrix
    .filter((r) => r.level === 'item')
    .map((r) => ({
      tipo: r.kind,
      nome: r.label,
      total: r.total / 100,
      por_mes: r.months.map((v) => v / 100),
      pct_faturamento: r.share != null ? Math.round(r.share * 1000) / 10 : null,
    }))
  const suppliers = new Map<string, number>()
  for (const l of ls.filter((l) => l.kind === 'saida')) {
    const k = plain(l.description)
      .replace(/[\d*/.-]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 40)
    if (k) suppliers.set(k, (suppliers.get(k) ?? 0) + l.cents)
  }
  const pt = prev ? totals(prev) : null
  const salesByCat = new Map<string, number>()
  for (const l of ls.filter((l) => l.revenue && l.sale))
    salesByCat.set(l.label, (salesByCat.get(l.label) ?? 0) + 1)
  return {
    ano: year,
    meses_no_recorte: months,
    faturamento: t.revenue / 100,
    outras_entradas: t.otherIncome / 100,
    custos: t.costs / 100,
    resultado: t.result / 100,
    margem_pct: t.margin != null ? Math.round(t.margin * 1000) / 10 : null,
    faturamento_por_mes: byMonth(ls.filter((l) => l.revenue)).map((v) => v / 100),
    custos_por_mes: byMonth(ls.filter((l) => l.kind === 'saida')).map((v) => v / 100),
    vendas_por_segmento: Object.fromEntries(salesByCat),
    linhas: items,
    maiores_fornecedores: [...suppliers.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 15)
      .map(([nome, v]) => ({ nome, total: v / 100 })),
    ano_anterior: pt
      ? { faturamento: pt.revenue / 100, custos: pt.costs / 100, resultado: pt.result / 100 }
      : null,
    grupos: groups.map((g) => g.name),
    categorias_sem_uso: categories
      .filter((c) => !c.archived_at && !ls.some((l) => l.categoryId === c.id))
      .map((c) => c.name)
      .slice(0, 20),
  }
}

export type Insight = {
  kind: 'alerta' | 'oportunidade' | 'observacao'
  title: string
  detail: string
  action: string
}

// ------------------------------------------------------------------ banco
