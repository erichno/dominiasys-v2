// Aprende com as conciliações já feitas: para cada linha pendente do extrato, diz o que o
// sistema faria (aprovar um lançamento existente, criar com categoria X ou ignorar) e quão
// seguro está disso. A tela de triagem usa a confiança para separar o que pode ser aprovado
// em lote do que precisa de olho humano.
import { daysBetween, todayIso, type FinData, type FinEntry, type StatementLine } from './finance'
import { friendlyTitle, suggestMatches } from './statements'

export type Tier = 'pronta' | 'revisar' | 'classificar'

export type LinePlan = {
  tier: Tier
  /** match: lançamento existente · new: criar a partir da linha · ignore: não vira lançamento */
  kind: 'match' | 'new' | 'ignore'
  entry?: FinEntry
  categoryId: string | null
  title: string
  confidence: number
  /** De onde vem a sugestão: histórico do usuário (regra), IA ou nenhuma (manual). */
  source: 'regra' | 'ia' | 'manual'
  /** Por que o sistema sugere isto, em uma frase. */
  basis: string
  /** Contraparte normalizada (com o sentido): agrupa linhas do mesmo pagador/recebedor. */
  group: string
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const NOISE = new Set([
  'pix',
  'ted',
  'doc',
  'deb',
  'cred',
  'pgto',
  'pagto',
  'pag',
  'transf',
  'transferencia',
  'rec',
  'recebido',
  'recebida',
  'env',
  'enviado',
  'enviada',
  'aut',
  'automatico',
  'pagamento',
  'de',
  'da',
  'do',
  'dos',
  'das',
  'ltda',
  'me',
  'sa',
  'epp',
  'eireli',
  'cp',
])

/** "PIX REC ANA PAULA S 123.***.***-45" → { k3: "ana paula", k2: "ana paula" } */
export function counterpartyKeys(description: string) {
  const all = norm(description)
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 2)
  const meaningful = all.filter((t) => !NOISE.has(t))
  const toks = meaningful.length ? meaningful : all
  return { k3: toks.slice(0, 3).join(' '), k2: toks.slice(0, 2).join(' ') }
}

type Decision = {
  desc: string
  dir: 'e' | 's'
  k2: string
  k3: string
  date: string
  amount: number
  categoryId: string | null
  title: string
  ignore: boolean
}

const dirOf = (cents: number): 'e' | 's' => (cents > 0 ? 'e' : 's')

/** Cada linha já resolvida (conciliada ou ignorada) vira um exemplo de decisão do usuário. */
export function decisionsFrom(data: Pick<FinData, 'lines' | 'entries'>): Decision[] {
  const byId = new Map(data.entries.map((e) => [e.id, e]))
  const out: Decision[] = []
  for (const l of data.lines) {
    if (l.status === 'pendente') continue
    const keys = counterpartyKeys(l.description)
    if (!keys.k2) continue
    const base = {
      desc: l.description,
      dir: dirOf(l.amount_cents),
      ...keys,
      date: l.posted_on,
      amount: Math.abs(l.amount_cents),
    }
    if (l.status === 'ignorado') out.push({ ...base, categoryId: null, title: '', ignore: true })
    else {
      const e = l.entry_id ? byId.get(l.entry_id) : undefined
      if (e?.category_id)
        out.push({ ...base, categoryId: e.category_id, title: e.description, ignore: false })
    }
  }
  return out
}

const recency = (date: string, today: string) =>
  Math.max(0.25, 0.5 ** (Math.max(0, daysBetween(today, date)) / 240))

type Learned = {
  ignore: boolean
  categoryId: string | null
  title: string
  confidence: number
  basis: string
}

function learn(line: StatementLine, history: Decision[], today: string): Learned | null {
  const keys = counterpartyKeys(line.description)
  if (!keys.k2) return null
  const dir = dirOf(line.amount_cents)
  const amount = Math.abs(line.amount_cents)
  let level = 1
  let pool = keys.k3 ? history.filter((d) => d.dir === dir && d.k3 === keys.k3) : []
  if (!pool.length) {
    pool = history.filter((d) => d.dir === dir && d.k2 === keys.k2)
    level = 0.8
  }
  if (!pool.length) return null

  const votes = new Map<string, { w: number; n: number; last: Decision }>()
  let total = 0
  for (const d of pool) {
    const w = recency(d.date, today) * (Math.abs(d.amount - amount) <= amount * 0.02 ? 1.5 : 1)
    const k = d.ignore ? 'ignore' : (d.categoryId ?? '')
    const v = votes.get(k) ?? { w: 0, n: 0, last: d }
    v.w += w
    v.n += 1
    if (d.date >= v.last.date) v.last = d
    votes.set(k, v)
    total += w
  }
  const [key, best] = [...votes.entries()].sort((a, b) => b[1].w - a[1].w)[0]!
  const n = pool.length
  const volume = n >= 3 ? 1 : n === 2 ? 0.9 : 0.7
  const confidence = (best.w / total) * volume * level
  const times =
    best.n === n ? (n === 1 ? 'na única vez anterior' : `${n} de ${n} vezes`) : `${best.n} de ${n} vezes`
  const basis =
    level < 1
      ? `Parecida com lançamentos anteriores (${times})`
      : best.last.ignore
        ? `Você ignorou esta contraparte ${times}`
        : `Você classificou assim ${times}`
  return {
    ignore: key === 'ignore',
    categoryId: key === 'ignore' ? null : key,
    title: best.last.title,
    confidence,
    basis,
  }
}

/** Mesma quantia, sentido contrário, em outra conta própria, em até 2 dias: transferência entre contas. */
function findTransfer(
  line: StatementLine,
  all: StatementLine[],
  data: Pick<FinData, 'accounts'>,
): string | null {
  for (const o of all) {
    if (o.id === line.id || o.account_id === line.account_id || o.status === 'conciliado') continue
    if (o.amount_cents !== -line.amount_cents || Math.abs(daysBetween(o.posted_on, line.posted_on)) > 2)
      continue
    const acc = data.accounts.find((a) => a.id === o.account_id)
    if (acc?.kind === 'conta') return acc.name
  }
  return null
}

export const READY_AT = 0.85
export const REVIEW_AT = 0.4

/**
 * Plano para cada linha pendente. `lines` são as linhas da conta (para casar com lançamentos
 * sem repetir); `rejected` são as linhas em que o usuário disse "não é esse lançamento".
 */
export function planLines(
  pending: StatementLine[],
  accountLines: StatementLine[],
  data: FinData,
  rejected: Set<string>,
): Map<string, LinePlan> {
  const today = todayIso()
  const history = decisionsFrom(data)
  const matches = suggestMatches(accountLines, data.entries)
  const out = new Map<string, LinePlan>()
  for (const l of pending) {
    const keys = counterpartyKeys(l.description)
    const group = keys.k2 ? `${dirOf(l.amount_cents)}:${keys.k2}` : ''
    const fallbackTitle = friendlyTitle(l.description)

    const entry = rejected.has(l.id) ? undefined : matches.get(l.id)
    if (entry) {
      const diff = Math.abs(daysBetween(l.posted_on, entry.entry_date))
      out.set(l.id, {
        tier: diff <= 3 ? 'pronta' : 'revisar',
        kind: 'match',
        entry,
        categoryId: entry.category_id,
        title: entry.description,
        confidence: diff <= 3 ? 0.95 : 0.7,
        basis:
          diff === 0
            ? 'Lançamento já cadastrado com o mesmo valor e a mesma data'
            : `Lançamento já cadastrado com o mesmo valor, ${diff} dia${diff === 1 ? '' : 's'} de diferença`,
        group,
        source: 'regra',
      })
      continue
    }

    const got = learn(l, history, today)
    if (got && got.confidence >= REVIEW_AT) {
      out.set(l.id, {
        tier: got.confidence >= READY_AT ? 'pronta' : 'revisar',
        kind: got.ignore ? 'ignore' : 'new',
        categoryId: got.categoryId,
        title: got.title || fallbackTitle,
        confidence: got.confidence,
        basis: got.basis,
        group,
        source: 'regra',
      })
      continue
    }

    const other = findTransfer(l, data.lines, data)
    if (other) {
      out.set(l.id, {
        tier: 'revisar',
        kind: 'ignore',
        categoryId: null,
        title: fallbackTitle,
        confidence: 0.8,
        basis: `Parece transferência entre suas contas (mesmo valor em ${other})`,
        group,
        source: 'regra',
      })
      continue
    }

    out.set(l.id, {
      tier: 'classificar',
      kind: 'new',
      categoryId: null,
      title: fallbackTitle,
      confidence: 0,
      basis: got ? 'Histórico dividido: escolha a categoria' : 'Sem histórico parecido',
      group,
      source: 'manual',
    })
  }
  return out
}

/** Exemplos de decisões anteriores parecidas com a linha: contexto para a IA aprender com o histórico do usuário. */
export function examplesFor(line: StatementLine, history: Decision[], max = 4) {
  const words = (t: string) =>
    new Set(
      norm(t)
        .replace(/[^a-z\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !NOISE.has(w)),
    )
  const mine = words(line.description)
  const dir = dirOf(line.amount_cents)
  const scored = history
    .filter((d) => d.dir === dir)
    .map((d) => ({ d, hits: [...words(d.desc)].filter((w) => mine.has(w)).length }))
    .sort((a, b) => b.hits - a.hits || b.d.date.localeCompare(a.d.date))
  const pick = scored.filter((x) => x.hits > 0).slice(0, max)
  return (pick.length ? pick : scored.slice(0, 3)).map(({ d }) => ({
    description: d.desc,
    category_id: d.ignore ? null : d.categoryId,
    ignored: d.ignore,
    title: d.title,
  }))
}

export type RuleCandidate = {
  dir: 'e' | 's'
  counterparty: string
  action: 'criar' | 'ignorar'
  categoryId: string | null
  title: string
  minCents: number
  maxCents: number
  /** Quantas decisões iguais sustentam a regra. */
  times: number
}

export const RULE_AFTER = 5

/** Contrapartes que o usuário sempre resolveu do mesmo jeito (pelo menos 5 vezes) e que ainda não têm regra. */
export function ruleCandidates(
  data: Pick<FinData, 'lines' | 'entries'>,
  existing: { dir: string; counterparty: string }[],
): RuleCandidate[] {
  const have = new Set(existing.map((r) => `${r.dir}:${r.counterparty}`))
  const groups = new Map<string, Decision[]>()
  for (const d of decisionsFrom(data))
    groups.set(`${d.dir}:${d.k2}`, [...(groups.get(`${d.dir}:${d.k2}`) ?? []), d])
  const out: RuleCandidate[] = []
  for (const [key, list] of groups) {
    if (have.has(key) || list.length < RULE_AFTER) continue
    const first = list[0]!
    const same = list.every((d) => d.ignore === first.ignore && d.categoryId === first.categoryId)
    if (!same) continue
    const last = [...list].sort((a, b) => b.date.localeCompare(a.date))[0]!
    const amounts = list.map((d) => d.amount)
    out.push({
      dir: first.dir,
      counterparty: first.k2,
      action: first.ignore ? 'ignorar' : 'criar',
      categoryId: first.categoryId,
      title: first.ignore ? '' : last.title,
      minCents: Math.min(...amounts),
      maxCents: Math.max(...amounts),
      times: list.length,
    })
  }
  return out.sort((a, b) => b.times - a.times)
}
