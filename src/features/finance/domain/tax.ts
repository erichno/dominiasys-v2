// Regime tributário e Simples Nacional — regras PURAS (sem banco nem React).
//
// Simples Nacional (LC 123/2006, tabelas da LC 155/2016): a alíquota efetiva do mês vem da receita bruta dos 12
// meses anteriores (RBT12) e do anexo: (RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12. Serviços como
// consultoria e desenvolvimento em TI (CNAE 6204-0/00, 6201-5/01…) ficam no Anexo V, mas vão para o Anexo III quando
// o Fator R (folha de salários dos 12 meses ÷ RBT12) é de 28% ou mais. Empresa com menos de 12 meses de atividade
// usa a média dos meses que já teve × 12 (no primeiro mês, a receita do próprio mês × 12).
//
// É ESTIMATIVA para planejar o caixa: o valor oficial é o do PGDAS-D (e do contador). Quem tem a alíquota exata
// pode informá-la em Metas, e ela vence o cálculo.
import { addMonths, revenueOf, ymOf, type FinCategory, type FinData, type FinEntry } from './finance'

export type TaxRegime = 'simples' | 'mei' | 'presumido' | 'real'
export const TAX_REGIME_LABEL: Record<TaxRegime, string> = {
  simples: 'Simples Nacional',
  mei: 'MEI',
  presumido: 'Lucro Presumido',
  real: 'Lucro Real',
}

/** Anexo fixo ou decidido mês a mês pelo Fator R (V, ou III com folha ≥ 28%). */
export type SimplesAnnex = 'III' | 'V' | 'fator_r'
export const ANNEX_LABEL: Record<SimplesAnnex, string> = {
  III: 'Anexo III',
  V: 'Anexo V',
  fator_r: 'Anexo V ou III pelo Fator R',
}

type Band = { upTo: number; rate: number; deduct: number }
/** Faixas em centavos: até quanto de RBT12, alíquota nominal e parcela a deduzir. */
const band = (upToReais: number, rate: number, deductReais: number): Band => ({
  upTo: upToReais * 100,
  rate,
  deduct: deductReais * 100,
})
export const SIMPLES_TABLES: Record<'III' | 'V', Band[]> = {
  III: [
    band(180_000, 0.06, 0),
    band(360_000, 0.112, 9_360),
    band(720_000, 0.135, 17_640),
    band(1_800_000, 0.16, 35_640),
    band(3_600_000, 0.21, 125_640),
    band(4_800_000, 0.33, 648_000),
  ],
  V: [
    band(180_000, 0.155, 0),
    band(360_000, 0.18, 4_500),
    band(720_000, 0.195, 9_900),
    band(1_800_000, 0.205, 17_100),
    band(3_600_000, 0.23, 62_100),
    band(4_800_000, 0.305, 540_000),
  ],
}
/** Teto do Simples (receita bruta no ano) e sublimite de ISS/ICMS dentro do DAS. */
export const SIMPLES_LIMIT_CENTS = 480_000_000
export const SIMPLES_SUBLIMIT_CENTS = 360_000_000
export const FATOR_R_MIN = 0.28

export type TaxSettings = {
  tax_regime: TaxRegime
  simples_annex: SimplesAnnex
  /** Início das atividades (AAAA-MM-DD); sem ele, vale o mês da primeira receita lançada. */
  activity_start: string | null
  /** Alíquota efetiva informada pelo contador (pontos-base, 600 = 6%); vence o cálculo. */
  simples_rate_bps: number | null
}

const sum = (list: FinEntry[]) => list.reduce((a, e) => a + e.amount_cents, 0)
const inMonth = (ym: string) => (e: FinEntry) => ymOf(e.entry_date) === ym

/** Receita do mês (competência: tudo o que foi lançado para o mês, recebido ou não; só o que conta como receita). */
export function monthRevenue(data: Pick<FinData, 'entries' | 'categories'>, ym: string): number {
  return revenueOf(data.entries.filter(inMonth(ym)), data.categories)
}

/** Categorias que entram na folha do Fator R (salários, pró-labore e encargos). */
const payrollIds = (categories: FinCategory[]) =>
  new Set(categories.filter((c) => c.counts_payroll).map((c) => c.id))

/** Folha do mês para o Fator R (saídas de categorias marcadas como folha; compra pessoal no cartão não entra). */
export function monthPayroll(data: Pick<FinData, 'entries' | 'categories'>, ym: string): number {
  const ids = payrollIds(data.categories)
  return sum(
    data.entries.filter(
      (e) => e.kind === 'saida' && !e.personal && !!e.category_id && ids.has(e.category_id) && inMonth(ym)(e),
    ),
  )
}

/** Primeiro mês de atividade: o informado ou o da primeira receita lançada. */
export function firstActivityYm(
  data: Pick<FinData, 'entries' | 'categories'>,
  settings: Pick<TaxSettings, 'activity_start'>,
) {
  if (settings.activity_start) return ymOf(settings.activity_start)
  const noRevenue = new Set(data.categories.filter((c) => !c.counts_revenue).map((c) => c.id))
  const first = data.entries
    .filter((e) => e.kind === 'entrada' && !(e.category_id && noRevenue.has(e.category_id)))
    .map((e) => ymOf(e.entry_date))
    .sort()[0]
  return first ?? null
}

export type Rbt12 = {
  /** RBT12 usado no cálculo (proporcionalizado se a empresa tem menos de 12 meses). */
  rbt12: number
  /** Folha dos mesmos meses, proporcionalizada do mesmo jeito. */
  payroll12: number
  /** Meses de atividade antes do mês de apuração (0 = primeiro mês). */
  monthsActive: number
  proportional: boolean
}

/** RBT12 e folha dos 12 meses anteriores ao mês de apuração, com a regra de início de atividade. */
export function rbt12For(
  data: Pick<FinData, 'entries' | 'categories'>,
  ym: string,
  settings: Pick<TaxSettings, 'activity_start'>,
): Rbt12 {
  const start = firstActivityYm(data, settings)
  const months = Array.from({ length: 12 }, (_, i) => addMonths(ym, -(i + 1))).filter(
    (m) => !start || m >= start,
  )
  if (start && ym < start) return { rbt12: 0, payroll12: 0, monthsActive: 0, proportional: false }
  if (months.length === 0) {
    // Primeiro mês de atividade: a receita do próprio mês × 12.
    return {
      rbt12: monthRevenue(data, ym) * 12,
      payroll12: monthPayroll(data, ym) * 12,
      monthsActive: 0,
      proportional: true,
    }
  }
  const revenue = months.reduce((a, m) => a + monthRevenue(data, m), 0)
  const payroll = months.reduce((a, m) => a + monthPayroll(data, m), 0)
  if (months.length === 12)
    return { rbt12: revenue, payroll12: payroll, monthsActive: 12, proportional: false }
  const factor = 12 / months.length
  return {
    rbt12: Math.round(revenue * factor),
    payroll12: Math.round(payroll * factor),
    monthsActive: months.length,
    proportional: true,
  }
}

/** Alíquota efetiva de um anexo para um RBT12 (até R$ 180 mil é a nominal da 1ª faixa). Acima do teto, null. */
export function effectiveRate(rbt12: number, annex: 'III' | 'V'): { rate: number; band: number } | null {
  const table = SIMPLES_TABLES[annex]
  const i = table.findIndex((b) => rbt12 <= b.upTo)
  if (i < 0) return null
  const b = table[i]!
  if (rbt12 <= 0 || i === 0) return { rate: table[0]!.rate, band: 1 }
  return { rate: (rbt12 * b.rate - b.deduct) / rbt12, band: i + 1 }
}

export type SimplesMonth = {
  ym: string
  revenue: number
  rbt12: number
  proportional: boolean
  monthsActive: number
  /** Folha ÷ RBT12 (null sem receita). */
  fatorR: number | null
  annex: 'III' | 'V'
  band: number | null
  /** Alíquota efetiva usada (a informada ou a calculada); null acima do teto. */
  rate: number | null
  rateSource: 'informada' | 'calculada'
  /** DAS estimado do mês = receita do mês × alíquota efetiva. */
  das: number | null
  /** Receita no ano até o mês (para o teto anual). */
  ytd: number
  overLimit: boolean
  overSublimit: boolean
}

/** Apuração estimada do Simples Nacional para um mês. */
export function simplesMonth(
  data: Pick<FinData, 'entries' | 'categories'>,
  ym: string,
  settings: TaxSettings,
): SimplesMonth {
  const r = rbt12For(data, ym, settings)
  const fatorR = r.rbt12 > 0 ? r.payroll12 / r.rbt12 : null
  const annex: 'III' | 'V' =
    settings.simples_annex === 'fator_r'
      ? fatorR !== null && fatorR >= FATOR_R_MIN
        ? 'III'
        : 'V'
      : settings.simples_annex
  const calc = effectiveRate(r.rbt12, annex)
  const informed = settings.simples_rate_bps != null ? settings.simples_rate_bps / 10000 : null
  const rate = informed ?? calc?.rate ?? null
  const revenue = monthRevenue(data, ym)
  const year = ym.slice(0, 4)
  let ytd = 0
  for (let m = `${year}-01`; m <= ym; m = addMonths(m, 1)) ytd += monthRevenue(data, m)
  return {
    ym,
    revenue,
    rbt12: r.rbt12,
    proportional: r.proportional,
    monthsActive: r.monthsActive,
    fatorR,
    annex,
    band: calc?.band ?? null,
    rate,
    rateSource: informed != null ? 'informada' : 'calculada',
    das: rate != null ? Math.round(revenue * rate) : null,
    ytd,
    overLimit: ytd > SIMPLES_LIMIT_CENTS,
    overSublimit: ytd > SIMPLES_SUBLIMIT_CENTS,
  }
}

/** Entradas de receita do mês sem nota fiscal emitida (empresa no Simples emite NF de toda venda). */
export function withoutInvoice(data: Pick<FinData, 'entries' | 'categories'>, ym: string): FinEntry[] {
  const noRevenue = new Set(data.categories.filter((c) => !c.counts_revenue).map((c) => c.id))
  return data.entries.filter(
    (e) =>
      e.kind === 'entrada' &&
      inMonth(ym)(e) &&
      !(e.category_id && noRevenue.has(e.category_id)) &&
      e.invoice_issued !== true,
  )
}
