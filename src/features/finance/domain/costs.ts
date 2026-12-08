import {
  addMonths,
  costEntries,
  monthEntries,
  revenueOf,
  todayIso,
  ymOf,
  type CostLine,
  type FinData,
} from './finance'

// Natureza do custo (fixo · variável · misto) e o custo fixo da empresa. Só leitura/cálculo (regras puras, sem banco).
// Classificação por CONTA DE CUSTO (o nome do gasto, normalizado): vale para todos os lançamentos dele. Ordem de quem manda:
// lançamento > conta de custo > categoria > sem classificação. Misto: parte fixa em % (o resto é variável).

export type CostNature = 'fixo' | 'variavel' | 'misto'
export const NATURE_LABEL: Record<CostNature, string> = { fixo: 'Fixo', variavel: 'Variável', misto: 'Misto' }

export type CostAccount = {
  id: string
  key: string
  name: string
  nature: CostNature
  fixed_bps: number | null
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const MONTHS =
  'jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez|janeiro|fevereiro|marco|abril|maio|junho|julho|agosto|setembro|outubro|novembro|dezembro'
const STOP = new Set([
  'de',
  'da',
  'do',
  'das',
  'dos',
  'e',
  'em',
  'a',
  'o',
  'as',
  'os',
  'no',
  'na',
  'ref',
  'pgto',
  'pagto',
  'pag',
  'parc',
  'parcela',
  'ltda',
  'me',
  'sa',
  'epp',
  'eireli',
])

/**
 * Nome do gasto normalizado: "Adobe 14/08", "ADOBE (2/12)" e "Adobe Creative ago/26" caem na mesma conta ("adobe" ou
 * "adobe creative"). Sem acento, sem datas, números, parcelas e meses; no máximo as 4 primeiras palavras.
 */
export function costKey(description: string): string {
  const t = norm(description)
    .replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/g, ' ')
    .replace(/\(?\b\d+\s*\/\s*\d+\b\)?/g, ' ')
    .replace(new RegExp(`\\b(${MONTHS})\\b\\s*[/.-]?\\s*\\d{0,4}`, 'g'), ' ')
    .replace(/\d+/g, ' ')
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP.has(w))
  return t.slice(0, 4).join(' ') || 'sem nome'
}

/** Nome para mostrar: a descrição sem data, parcela, mês e número ("Aluguel 05/10" → "Aluguel"); mantém acento e maiúsculas. */
export function displayName(description: string): string {
  const clean = description
    .replace(/\b\d{1,2}[/.-]\d{1,2}([/.-]\d{2,4})?\b/g, ' ')
    .replace(/\(?\b\d+\s*\/\s*\d+\b\)?/g, ' ')
    .replace(new RegExp(`(?<![\\p{L}])(${MONTHS}|mar[cç]o)(?![\\p{L}])\\s*[/.-]?\\s*\\d{0,4}`, 'giu'), ' ')
    .replace(/\b\d+\b/g, ' ')
    .replace(/[\s\-–—:/,()]+/g, ' ')
    .trim()
  return clean.length >= 2 ? clean : description.trim()
}

export type Resolved = {
  nature: CostNature | null
  /** 0..1: quanto do valor é fixo (fixo=1, variável=0, misto=% informado). */ fixedShare: number
  source: 'lancamento' | 'conta' | 'categoria' | null
}

type Lookup = {
  byKey: Map<string, CostAccount>
  cat: Map<string, { nature: CostNature | null; bps: number | null }>
}
export function lookupFor(data: Pick<FinData, 'costAccounts' | 'categories'>): Lookup {
  return {
    byKey: new Map((data.costAccounts ?? []).map((a) => [a.key, a])),
    cat: new Map(
      data.categories.map((c) => [c.id, { nature: c.cost_nature ?? null, bps: c.cost_fixed_bps ?? null }]),
    ),
  }
}
const shareOf = (nature: CostNature, bps: number | null) =>
  nature === 'fixo' ? 1 : nature === 'variavel' ? 0 : Math.max(0, Math.min(10000, bps ?? 0)) / 10000

export function resolveNature(
  e: Pick<CostLine, 'description' | 'category_id' | 'cost_nature' | 'cost_fixed_bps'>,
  lk: Lookup,
): Resolved {
  if (e.cost_nature)
    return {
      nature: e.cost_nature,
      fixedShare: shareOf(e.cost_nature, e.cost_fixed_bps ?? null),
      source: 'lancamento',
    }
  const acc = lk.byKey.get(costKey(e.description))
  if (acc) return { nature: acc.nature, fixedShare: shareOf(acc.nature, acc.fixed_bps), source: 'conta' }
  const c = e.category_id ? lk.cat.get(e.category_id) : undefined
  if (c?.nature) return { nature: c.nature, fixedShare: shareOf(c.nature, c.bps), source: 'categoria' }
  return { nature: null, fixedShare: 0, source: null }
}

/** Custos da empresa no mês (pelo caixa; itens de cartão na data do pagamento da fatura). Compra pessoal no cartão fica de fora. */
export function companyCosts(data: FinData, ym: string): CostLine[] {
  return costEntries(data, ym).filter((e) => !e.personal)
}

export type CostSplit = { fixed: number; variable: number; unclassified: number; total: number }
const zero = (): CostSplit => ({ fixed: 0, variable: 0, unclassified: 0, total: 0 })

/** Fixo / variável / sem classificação de um mês. Misto reparte pelo % fixo. */
export function costSplit(data: FinData, ym: string, lk = lookupFor(data)): CostSplit {
  const out = zero()
  for (const e of companyCosts(data, ym)) {
    const r = resolveNature(e, lk)
    out.total += e.amount_cents
    if (!r.nature) out.unclassified += e.amount_cents
    else {
      const fixed = Math.round(e.amount_cents * r.fixedShare)
      out.fixed += fixed
      out.variable += e.amount_cents - fixed
    }
  }
  return out
}

/** Valor fixo de cada conta de custo no mês: { chave → { nome, centavos } }. */
function fixedByKey(data: FinData, ym: string, lk: Lookup) {
  const m = new Map<string, { name: string; cents: number }>()
  for (const e of companyCosts(data, ym)) {
    const r = resolveNature(e, lk)
    const fixed = r.nature ? Math.round(e.amount_cents * r.fixedShare) : 0
    if (fixed <= 0) continue
    const key = costKey(e.description)
    const cur = m.get(key) ?? { name: lk.byKey.get(key)?.name ?? displayName(e.description), cents: 0 }
    cur.cents += fixed
    m.set(key, cur)
  }
  return m
}

export type FixedForecast = {
  /** Fixo que já está lançado no mês (pago ou a pagar/programado). */
  launched: number
  /** Fixo que costuma se repetir todo mês e ainda não foi lançado neste mês (estimativa pela média dos últimos meses fechados). */
  estimated: number
  items: { key: string; name: string; cents: number }[]
}

/** Quantos meses fechados olhar para saber o que se repete todo mês, e em quantos deles a conta precisa ter aparecido. */
export const RECURRING_WINDOW = 3
export const RECURRING_MIN = 2

/**
 * Custo fixo previsto de um mês de hoje em diante: o que já está lançado + as contas fixas recorrentes (apareceram em pelo menos
 * 2 dos últimos 3 meses fechados) que ainda não têm lançamento neste mês, pela média. Mês passado: só o realizado.
 */
export function fixedForecast(
  data: FinData,
  ym: string,
  nowYm = ymOf(todayIso()),
  lk = lookupFor(data),
): FixedForecast {
  const launched = costSplit(data, ym, lk).fixed
  if (ym < nowYm) return { launched, estimated: 0, items: [] }
  const hist = Array.from({ length: RECURRING_WINDOW }, (_, i) =>
    fixedByKey(data, addMonths(nowYm, -(i + 1)), lk),
  )
  const here = fixedByKey(data, ym, lk)
  const keys = new Set(hist.flatMap((m) => [...m.keys()]))
  const items: FixedForecast['items'] = []
  for (const key of keys) {
    const seen = hist.map((m) => m.get(key)).filter((x): x is { name: string; cents: number } => !!x)
    if (seen.length < RECURRING_MIN || here.has(key)) continue
    items.push({
      key,
      name: seen[0]!.name,
      cents: Math.round(seen.reduce((a, s) => a + s.cents, 0) / seen.length),
    })
  }
  items.sort((a, b) => b.cents - a.cents)
  return { launched, estimated: items.reduce((a, i) => a + i.cents, 0), items }
}

export type BreakEven =
  | {
      ok: true
      fixed: number
      margin: number
      needed: number
      revenue: number
      windowMonths: string[]
      unclassified: number
    }
  | { ok: false; reason: string; fixed: number; unclassified: number; windowMonths: string[] }

/**
 * Ponto de equilíbrio do mês: quanto faturar para cobrir o custo fixo = custo fixo ÷ margem de contribuição, com a margem
 * ((faturamento − custos variáveis) ÷ faturamento) dos últimos 3 meses fechados. Custo fixo: o realizado (mês passado) ou o
 * previsto (mês corrente e futuros). `revenue` = faturamento já lançado no mês.
 */
export function breakEven(
  data: FinData,
  ym: string,
  nowYm = ymOf(todayIso()),
  lk = lookupFor(data),
): BreakEven {
  const f = fixedForecast(data, ym, nowYm, lk)
  const fixed = f.launched + f.estimated
  const last = ym < nowYm ? ym : addMonths(nowYm, -1)
  const windowMonths = [addMonths(last, -2), addMonths(last, -1), last]
  let rev = 0
  let variable = 0
  let unclassified = 0
  for (const w of windowMonths) {
    rev += revenueOf(
      monthEntries(data, w).filter((e) => e.kind === 'entrada'),
      data.categories,
    )
    const s = costSplit(data, w, lk)
    variable += s.variable
    unclassified += s.unclassified
  }
  if (rev <= 0)
    return {
      ok: false,
      reason: 'Sem faturamento nos últimos meses para calcular a margem.',
      fixed,
      unclassified,
      windowMonths,
    }
  const margin = (rev - variable) / rev
  if (margin <= 0)
    return {
      ok: false,
      reason:
        'Os custos variáveis dos últimos meses são maiores que o faturamento: não há margem para cobrir o fixo.',
      fixed,
      unclassified,
      windowMonths,
    }
  return {
    ok: true,
    fixed,
    margin,
    needed: Math.round(fixed / margin),
    revenue: revenueOf(
      monthEntries(data, ym).filter((e) => e.kind === 'entrada'),
      data.categories,
    ),
    windowMonths,
    unclassified,
  }
}

export type CostRow = {
  key: string
  /** O nome mais comum entre as descrições dessa conta. */
  name: string
  examples: string[]
  categories: string[]
  count: number
  total: number
  last: string
  /** Natureza que vale hoje para a conta (da conta de custo ou, na falta, da categoria). */
  nature: CostNature | null
  fixed_bps: number | null
  source: 'conta' | 'categoria' | null
}

/** Todas as contas de custo (nomes de gasto distintos) com quanto pesam, para classificar em lote. Maiores primeiro. */
export function costRows(data: FinData, nowYm = ymOf(todayIso())): CostRow[] {
  const lk = lookupFor(data)
  const catName = new Map(data.categories.map((c) => [c.id, c.name]))
  const dates = data.entries
    .filter((e) => e.kind === 'saida')
    .map((e) => ymOf(e.entry_date))
    .sort()
  if (!dates.length) return []
  const first = dates[0]!
  const lastYm = dates[dates.length - 1]! > nowYm ? dates[dates.length - 1]! : nowYm
  const groups = new Map<
    string,
    {
      names: Map<string, number>
      cats: Set<string>
      count: number
      total: number
      last: string
      line: CostLine
    }
  >()
  for (let ym = first; ym <= lastYm; ym = addMonths(ym, 1)) {
    for (const e of companyCosts(data, ym)) {
      const key = costKey(e.description)
      const g = groups.get(key) ?? {
        names: new Map(),
        cats: new Set(),
        count: 0,
        total: 0,
        last: '',
        line: e,
      }
      const nm = displayName(e.description)
      g.names.set(nm, (g.names.get(nm) ?? 0) + 1)
      if (e.category_id && catName.get(e.category_id)) g.cats.add(catName.get(e.category_id)!)
      g.count++
      g.total += e.amount_cents
      if (e.entry_date > g.last) {
        g.last = e.entry_date
        g.line = e
      }
      groups.set(key, g)
    }
  }
  const rows: CostRow[] = []
  for (const [key, g] of groups) {
    const sorted = [...g.names.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    const acc = lk.byKey.get(key)
    // Sem conta de custo, mostra o que a categoria da conta já diz (a mais recente), sem marcar como "da conta".
    const cat = !acc && g.line.category_id ? lk.cat.get(g.line.category_id) : undefined
    rows.push({
      key,
      name: sorted[0]![0],
      examples: sorted.slice(0, 3).map((x) => x[0]),
      categories: [...g.cats].sort(),
      count: g.count,
      total: g.total,
      last: g.last,
      nature: acc ? acc.nature : (cat?.nature ?? null),
      fixed_bps: acc ? acc.fixed_bps : (cat?.bps ?? null),
      source: acc ? 'conta' : cat?.nature ? 'categoria' : null,
    })
  }
  return rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
}

/** Quanto das contas e do valor já está classificado (por conta de custo ou pela categoria). */
export function classifiedShare(rows: CostRow[]) {
  const total = rows.reduce((a, r) => a + r.total, 0)
  const done = rows.filter((r) => r.nature)
  const doneTotal = done.reduce((a, r) => a + r.total, 0)
  return {
    accounts: rows.length,
    classified: done.length,
    pctAccounts: rows.length ? done.length / rows.length : 1,
    pctValue: total ? doneTotal / total : 1,
    unclassifiedTotal: total - doneTotal,
  }
}
