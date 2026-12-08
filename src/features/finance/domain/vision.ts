// Leitura de prints de extrato e fatura por IA com visão: junção de prints fora de ordem e a conferência
// pelo "Saldo do dia" (regras PURAS; a chamada à IA é da porta FinanceAiGateway).
import type { BalanceCheck, DraftLine, ParsedText } from './text-import'

export type PartRead = ParsedText & {
  dayBalances: { date: string; balance_cents: number }[]
  note: string | null
}

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const same = (a: DraftLine, b: DraftLine) =>
  a.date === b.date &&
  a.amount_cents === b.amount_cents &&
  norm(a.description) === norm(b.description) &&
  (!a.time || !b.time || a.time === b.time)

/**
 * Junta partes de um mesmo PDF, na ordem das páginas. Páginas não se sobrepõem (o que se repete no fim de uma e no
 * começo da outra são lançamentos diferentes), então nada é removido; lançamentos do topo de uma parte sem dia
 * continuam o dia em que a parte anterior parou.
 */
export function mergeInOrder(parts: PartRead[]): PartRead {
  if (parts.length === 1) return parts[0]!
  const acc: DraftLine[] = []
  for (const p of parts) {
    let carry = acc.length ? acc[acc.length - 1]!.date : ''
    let leading = true
    for (const l of p.lines) {
      if (l.date) leading = false
      acc.push(leading && !l.date && carry ? { ...l, date: carry, uncertain: false } : l)
      carry = acc[acc.length - 1]!.date || carry
    }
  }
  const balances = new Map<string, number>()
  for (const p of parts)
    for (const b of p.dayBalances) if (!balances.has(b.date)) balances.set(b.date, b.balance_cents)
  const pick = <K extends 'dueDate' | 'invoiceTotal'>(k: K) =>
    parts.map((p) => p[k]).find((v) => v != null) ?? null
  return {
    ...parts[0]!,
    lines: acc,
    dueDate: pick('dueDate'),
    invoiceTotal: pick('invoiceTotal'),
    dayBalances: [...balances].map(([date, balance_cents]) => ({ date, balance_cents })),
    note:
      parts
        .map((p) => p.note)
        .filter(Boolean)
        .join(' ') || null,
  }
}

/**
 * Junta prints lidos separadamente, em qualquer ordem: ordena pelo período que cada um cobre (do mesmo jeito
 * que a lista corre: do mais novo ao mais velho, ou o contrário) e remove o trecho que se repete na emenda.
 * Itens do topo sem dia (cortados) que já aparecem com dia em outro print são descartados como repetidos.
 */
export function mergeReads(parts: PartRead[]): PartRead {
  if (parts.length === 1) return parts[0]!
  const span = (p: PartRead) => {
    const ds = p.lines
      .filter((l) => !l.uncertain && l.date)
      .map((l) => l.date)
      .sort()
    return ds.length ? { min: ds[0]!, max: ds[ds.length - 1]! } : null
  }
  // Direção da lista: compara o primeiro e o último dia certos de cada print.
  let desc = 0,
    asc = 0
  for (const p of parts) {
    const ds = p.lines.filter((l) => !l.uncertain && l.date).map((l) => l.date)
    if (ds.length > 1 && ds[0]! > ds[ds.length - 1]!) desc++
    else if (ds.length > 1 && ds[0]! < ds[ds.length - 1]!) asc++
  }
  const descending = desc >= asc
  const ordered = [...parts].sort((a, b) => {
    const sa = span(a),
      sb = span(b)
    if (!sa || !sb) return 0
    return descending
      ? sb.max.localeCompare(sa.max) || sb.min.localeCompare(sa.min)
      : sa.min.localeCompare(sb.min) || sa.max.localeCompare(sb.max)
  })

  let acc: DraftLine[] = []
  for (const p of ordered) {
    let n = Math.min(acc.length, p.lines.length)
    while (n > 0 && !acc.slice(-n).every((l, i) => same(l, p.lines[i]!))) n--
    acc = acc.concat(p.lines.slice(n))
  }
  // Sem dia no topo de um print que também está em outro com dia: é o mesmo lançamento.
  const sure = acc.filter((l) => !l.uncertain)
  const used = new Set<DraftLine>()
  acc = acc.filter((l) => {
    if (!l.uncertain) return true
    const twin = sure.find(
      (s) =>
        !used.has(s) &&
        s.amount_cents === l.amount_cents &&
        norm(s.description) === norm(l.description) &&
        (!s.time || !l.time || s.time === l.time),
    )
    if (twin) used.add(twin)
    return !twin
  })

  const balances = new Map<string, number>()
  for (const p of ordered)
    for (const b of p.dayBalances) if (!balances.has(b.date)) balances.set(b.date, b.balance_cents)
  const pick = <K extends 'dueDate' | 'invoiceTotal'>(k: K) =>
    ordered.map((p) => p[k]).find((v) => v != null) ?? null
  return {
    ...ordered[0]!,
    lines: acc,
    dueDate: pick('dueDate'),
    invoiceTotal: pick('invoiceTotal'),
    dayBalances: [...balances].map(([date, balance_cents]) => ({ date, balance_cents })),
    note:
      ordered
        .map((p) => p.note)
        .filter(Boolean)
        .join(' ') || null,
  }
}

const fmt = (c: number) => (c / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const dm = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`

/**
 * Confere cada dia pelo "Saldo do dia": saldo(dia) − saldo(dia anterior) tem de ser igual à soma dos lançamentos do dia.
 * Quando não fecha, procura o MENOR conjunto de lançamentos cujo sentido invertido faz fechar (primeiro os que a IA
 * marcou como palpite); só corrige quando a solução é única. Sem solução, avisa que o dia não fecha.
 * Só confere dias com os dois saldos visíveis e sem lançamento de dia cortado, para não acusar print incompleto.
 */
export function reconcileDayBalances(
  lines: DraftLine[],
  balances: { date: string; balance_cents: number }[],
): { lines: DraftLine[]; checks: BalanceCheck[] } {
  const checks: BalanceCheck[] = []
  const bal = new Map(balances.map((b) => [b.date, b.balance_cents]))
  if (bal.size < 2) return { lines, checks }
  const out = lines.map((l) => ({ ...l }))
  // Dias na ordem em que aparecem; o dia "anterior" é o vizinho mais velho.
  const order: string[] = []
  for (const l of out) if (!l.uncertain && l.date && !order.includes(l.date)) order.push(l.date)
  for (const d of bal.keys()) if (!order.includes(d)) order.push(d)
  const ordered = order.sort()
  const hasCut = out.some((l) => l.uncertain)

  for (let i = 1; i < ordered.length; i++) {
    const day = ordered[i]!,
      prev = ordered[i - 1]!
    if (!bal.has(day) || !bal.has(prev)) continue
    const items = out.filter((l) => !l.uncertain && l.date === day)
    if (!items.length) continue
    const delta = bal.get(day)! - bal.get(prev)!
    const net = items.reduce((a, l) => a + l.amount_cents, 0)
    if (net === delta) {
      checks.push({
        date: day,
        status: 'ok',
        text: `${dm(day)}: confere com o saldo do dia (${fmt(bal.get(day)!)}).`,
      })
      continue
    }
    // Inverter o sentido de uma linha muda a soma em 2× o valor dela. Busca com até 3 inversões.
    const need = net - delta
    const cost = (l: DraftLine) => (l.dirUnsure ? 1 : 3)
    let best: { idx: number[]; cost: number }[] = []
    const n = items.length
    const walk = (start: number, picked: number[], sum: number) => {
      if (picked.length && sum === need) {
        const c = picked.reduce((a, k) => a + cost(items[k]!), 0)
        if (!best.length || c < best[0]!.cost) best = [{ idx: [...picked], cost: c }]
        else if (c === best[0]!.cost) best.push({ idx: [...picked], cost: c })
      }
      if (picked.length === 3) return
      for (let k = start; k < n; k++) walk(k + 1, [...picked, k], sum + 2 * items[k]!.amount_cents)
    }
    if (n <= 20) walk(0, [], 0)
    if (best.length === 1) {
      for (const k of best[0]!.idx) {
        const item = items[k]!
        item.amount_cents = -item.amount_cents
        item.flipped = true
        item.dirUnsure = false
      }
      checks.push({
        date: day,
        status: 'fixed',
        text: `${dm(day)}: o saldo do dia só fecha invertendo ${best[0]!.idx.map((k) => `“${items[k]!.description}”`).join(', ')} — corrigi o sentido.`,
      })
    } else {
      checks.push({
        date: day,
        status: 'diff',
        text: `${dm(day)}: o saldo do dia varia ${fmt(delta)}, mas as linhas lidas somam ${fmt(net)}${best.length > 1 ? ' e há mais de uma forma de acertar' : ''}${hasCut ? '' : ' — pode faltar uma linha ou haver um sentido trocado'}. Confira este dia.`,
      })
    }
  }
  return { lines: out, checks }
}

/**
 * Lançamentos de topo de print (dia cortado) recebem o dia visível mais próximo, só como ponto de partida:
 * seguem marcados como "uncertain" para a pessoa confirmar a data na conferência.
 */
export function fillCutDates(lines: DraftLine[], today: string): DraftLine[] {
  return lines.map((l, i) => {
    if (l.date) return l
    const next = lines.slice(i + 1).find((x) => x.date)?.date
    const prev = [...lines.slice(0, i)].reverse().find((x) => x.date)?.date
    return { ...l, date: next ?? prev ?? today, uncertain: true }
  })
}
