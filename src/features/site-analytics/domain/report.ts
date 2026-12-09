// O relatório de acessos: tipos, leitura segura do que o banco devolve e as contas que a tela mostra.

export interface Totals {
  readonly views: number
  readonly visitors: number
  readonly sessions: number
  /** Sessões de uma página só. */
  readonly bounced: number
  readonly newVisitors: number
  /** Contatos enviados pelo formulário do site. */
  readonly contacts: number
}

export interface DailyPoint {
  readonly day: string
  readonly views: number
  readonly visitors: number
  readonly contacts: number
}

export interface Ranked {
  readonly key: string
  readonly views: number
  readonly visitors: number
  readonly sessions: number
}

export interface HeatCell {
  /** 1 = segunda … 7 = domingo. */
  readonly dow: number
  readonly hour: number
  readonly views: number
}

export interface AccessReport {
  readonly from: string
  readonly to: string
  readonly current: Totals
  readonly previous: Totals
  /** Visitantes nos últimos 5 minutos. */
  readonly live: number
  readonly daily: readonly DailyPoint[]
  readonly pages: readonly Ranked[]
  readonly sources: readonly Ranked[]
  readonly campaigns: readonly Ranked[]
  readonly devices: readonly Ranked[]
  readonly browsers: readonly Ranked[]
  readonly systems: readonly Ranked[]
  readonly heat: readonly HeatCell[]
}

const num = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : 0)
const str = (value: unknown) => (typeof value === 'string' ? value : '')
const list = (value: unknown): readonly Record<string, unknown>[] =>
  Array.isArray(value) ? value.filter((v): v is Record<string, unknown> => !!v && typeof v === 'object') : []
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {}

const totalsOf = (raw: unknown): Totals => {
  const o = obj(raw)
  return {
    views: num(o.views),
    visitors: num(o.visitors),
    sessions: num(o.sessions),
    bounced: num(o.bounced),
    newVisitors: num(o.new_visitors),
    contacts: num(o.contacts),
  }
}
const rankedOf = (raw: unknown): readonly Ranked[] =>
  list(raw).map((o) => ({
    key: str(o.key),
    views: num(o.views),
    visitors: num(o.visitors),
    sessions: num(o.sessions),
  }))

/** Lê o JSON do banco sem confiar no formato: campo faltando vira zero, nunca quebra a tela. */
export function parseReport(raw: unknown): AccessReport {
  const o = obj(raw)
  return {
    from: str(o.from),
    to: str(o.to),
    current: totalsOf(o.current),
    previous: totalsOf(o.previous),
    live: num(o.live),
    daily: list(o.daily).map((d) => ({
      day: str(d.day),
      views: num(d.views),
      visitors: num(d.visitors),
      contacts: num(d.contacts),
    })),
    pages: rankedOf(o.pages),
    sources: rankedOf(o.sources),
    campaigns: rankedOf(o.campaigns),
    devices: rankedOf(o.devices),
    browsers: rankedOf(o.browsers),
    systems: rankedOf(o.systems),
    heat: list(o.heat).map((h) => ({ dow: num(h.dow), hour: num(h.hour), views: num(h.views) })),
  }
}

// ---------------------------------------------------------------- períodos

export type Preset = '7d' | '30d' | '90d' | '12m'

export const PRESETS: readonly { key: Preset; label: string; days: number }[] = [
  { key: '7d', label: '7 dias', days: 7 },
  { key: '30d', label: '30 dias', days: 30 },
  { key: '90d', label: '90 dias', days: 90 },
  { key: '12m', label: '12 meses', days: 365 },
]

export const isoDay = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`

/** Últimos N dias terminando hoje (hoje conta como o último dia). */
export function rangeFor(preset: Preset, today: Date): { from: string; to: string } {
  const days = PRESETS.find((p) => p.key === preset)?.days ?? 30
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate() - (days - 1))
  return { from: isoDay(start), to: isoDay(today) }
}

// ---------------------------------------------------------------- contas

/** Variação em relação ao período anterior, em %. `null` quando não há base (anterior zerado). */
export function pctChange(current: number, previous: number): number | null {
  if (previous <= 0) return null
  return ((current - previous) / previous) * 100
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : 0)
export const bounceRate = (t: Totals) => ratio(t.bounced, t.sessions) * 100
export const pagesPerSession = (t: Totals) => ratio(t.views, t.sessions)
/** Contatos por visitante, em %. */
export const conversionRate = (t: Totals) => ratio(t.contacts, t.visitors) * 100
export const returningVisitors = (t: Totals) => Math.max(0, t.visitors - t.newVisitors)

/** Participação de cada item no total da lista, em %. */
export function shares<T extends { visitors: number }>(items: readonly T[]) {
  const total = items.reduce((a, i) => a + i.visitors, 0)
  return items.map((item) => ({ item, pct: ratio(item.visitors, total) * 100 }))
}

/** Grade 7 (seg–dom) × 24 (hora) e o maior valor, para pintar o mapa de calor. */
export function heatGrid(cells: readonly HeatCell[]) {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0))
  for (const c of cells)
    if (c.dow >= 1 && c.dow <= 7 && c.hour >= 0 && c.hour <= 23) grid[c.dow - 1]![c.hour] = c.views
  return { grid, max: Math.max(0, ...grid.flat()) }
}

/** Faixa de horário com mais visitas (ex.: "terça, 14h"), para o resumo do mapa. */
export function peakSlot(cells: readonly HeatCell[]) {
  const best = [...cells].sort((a, b) => b.views - a.views)[0]
  return best && best.views > 0 ? { dow: best.dow, hour: best.hour, views: best.views } : null
}

// ---------------------------------------------------------------- textos

export const WEEKDAYS = ['segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado', 'domingo'] as const
export const WEEKDAYS_SHORT = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const

const PAGE_LABELS: Record<string, string> = {
  '/': 'Página principal',
  '/login': 'Entrar',
  '/ficha-cadastral': 'Ficha cadastral',
}
export const pageLabel = (path: string) => PAGE_LABELS[path] ?? path

export const sourceLabel = (key: string) => (key === 'direto' ? 'Direto (digitou o endereço ou salvou)' : key)

export const DEVICE_LABELS: Record<string, string> = {
  desktop: 'Computador',
  mobile: 'Celular',
  tablet: 'Tablet',
}
export const deviceLabel = (key: string) => DEVICE_LABELS[key] ?? key

const nf = new Intl.NumberFormat('pt-BR')
export const formatInt = (n: number) => nf.format(Math.round(n))
export const formatCompact = (n: number) =>
  n >= 10_000 ? `${nf.format(Math.round(n / 100) / 10)} mil` : nf.format(Math.round(n))
export const formatPercent = (n: number, digits = 1) =>
  `${n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: digits })}%`
export const formatDecimal = (n: number, digits = 1) =>
  n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })

export const dayLabel = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`
