import { effectiveRate, rbt12For, simplesMonth, withoutInvoice, type TaxSettings } from './tax'
import type { FinCategory, FinData, FinEntry } from './finance'

let n = 0
const entry = (o: Partial<FinEntry>): FinEntry => ({
  id: `e${++n}`,
  kind: 'entrada',
  description: 'Serviços prestados',
  amount_cents: 0,
  entry_date: '2026-06-30',
  status: 'recebido',
  category_id: 'consulting',
  account_id: 'conta',
  payment_method: null,
  installment_no: null,
  installments_total: null,
  invoice_issued: true,
  personal: false,
  notes: null,
  source_kind: null,
  source_ref: null,
  ...o,
})
const cat = (id: string, kind: 'entrada' | 'saida', extra: Partial<FinCategory> = {}): FinCategory => ({
  id,
  kind,
  name: id,
  counts_revenue: true,
  settles_card: false,
  is_aporte: false,
  is_extra: false,
  counts_payroll: false,
  cost_nature: null,
  cost_fixed_bps: null,
  position: 0,
  archived_at: null,
  ...extra,
})
const categories = [
  cat('consulting', 'entrada'),
  cat('aporte', 'entrada', { counts_revenue: false, is_aporte: true }),
  cat('prolabore', 'saida', { counts_payroll: true }),
  cat('terceiros', 'saida'),
]
const settings: TaxSettings = {
  tax_regime: 'simples',
  simples_annex: 'fator_r',
  activity_start: '2026-06-01',
  simples_rate_bps: null,
}
const data = (entries: FinEntry[]): Pick<FinData, 'entries' | 'categories'> => ({ entries, categories })

describe('Simples Nacional', () => {
  it('alíquota efetiva pelas tabelas da LC 155/2016 (Anexos III e V)', () => {
    expect(effectiveRate(180_000_00, 'V')).toEqual({ rate: 0.155, band: 1 })
    expect(effectiveRate(180_000_00, 'III')).toEqual({ rate: 0.06, band: 1 })
    // 500 mil: 3ª faixa. V: (500.000 × 19,5% − 9.900) ÷ 500.000 = 17,52%; III: (× 13,5% − 17.640) = 9,972%.
    expect(effectiveRate(500_000_00, 'V')?.rate).toBeCloseTo(0.1752, 6)
    expect(effectiveRate(500_000_00, 'III')?.rate).toBeCloseTo(0.09972, 6)
    expect(effectiveRate(4_800_000_01, 'V')).toBeNull()
  })

  it('primeiro mês de atividade: RBT12 = receita do mês × 12 (nota de jun/2026: R$ 22.853,50)', () => {
    const d = data([entry({ amount_cents: 22_853_50 })])
    const r = rbt12For(d, '2026-06', settings)
    expect(r).toMatchObject({ rbt12: 274_242_00, monthsActive: 0, proportional: true })
    const m = simplesMonth(d, '2026-06', settings)
    // Sem folha, Fator R 0% → Anexo V, 2ª faixa: 18% − 4.500 ÷ 274.242.
    expect(m.annex).toBe('V')
    expect(m.band).toBe(2)
    expect(m.rate).toBeCloseTo(0.18 - 4_500_00 / 274_242_00, 8)
    expect(m.das).toBe(Math.round(22_853_50 * m.rate!))
  })

  it('menos de 12 meses: média dos meses de atividade × 12; aporte não é receita', () => {
    const d = data([
      entry({ amount_cents: 20_000_00, entry_date: '2026-06-15' }),
      entry({ amount_cents: 30_000_00, entry_date: '2026-07-15' }),
      entry({ amount_cents: 50_000_00, entry_date: '2026-07-20', category_id: 'aporte' }),
    ])
    expect(rbt12For(d, '2026-08', settings)).toMatchObject({
      rbt12: 300_000_00,
      monthsActive: 2,
      proportional: true,
    })
  })

  it('Fator R ≥ 28% leva ao Anexo III; terceiros PJ não contam como folha', () => {
    const base = [entry({ amount_cents: 20_000_00, entry_date: '2026-06-15' })]
    const pl = entry({
      kind: 'saida',
      status: 'pago',
      category_id: 'prolabore',
      amount_cents: 6_000_00,
      entry_date: '2026-06-20',
    })
    const pj = entry({
      kind: 'saida',
      status: 'pago',
      category_id: 'terceiros',
      amount_cents: 9_000_00,
      entry_date: '2026-06-20',
    })
    expect(simplesMonth(data([...base, pl]), '2026-07', settings)).toMatchObject({
      annex: 'III',
      fatorR: 0.3,
    })
    expect(simplesMonth(data([...base, pj]), '2026-07', settings)).toMatchObject({ annex: 'V', fatorR: 0 })
  })

  it('alíquota informada pelo contador vence o cálculo; teto anual de R$ 4,8 mi e sublimite de R$ 3,6 mi', () => {
    const d = data([entry({ amount_cents: 3_700_000_00, entry_date: '2026-06-15' })])
    const m = simplesMonth(d, '2026-06', { ...settings, simples_rate_bps: 1000 })
    expect([m.rate, m.rateSource, m.overSublimit, m.overLimit]).toEqual([0.1, 'informada', true, false])
  })

  it('receitas do mês sem nota fiscal emitida', () => {
    const d = data([
      entry({ amount_cents: 1_000_00, invoice_issued: null }),
      entry({ amount_cents: 2_000_00 }),
      entry({ amount_cents: 3_000_00, category_id: 'aporte', invoice_issued: false }),
    ])
    expect(withoutInvoice(d, '2026-06').map((e) => e.amount_cents)).toEqual([1_000_00])
  })
})
