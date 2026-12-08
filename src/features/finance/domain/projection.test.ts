import { describe, expect, it } from 'vitest'
import type { FinEntry } from './finance'
import { baseDescription, defaultProjectionCount, planProjection, projectionDates } from './projection'

const entry = (over: Partial<FinEntry> = {}): FinEntry => ({
  id: 'e1',
  kind: 'entrada',
  description: 'Contrato Acme',
  amount_cents: 200_000,
  entry_date: '2026-12-10',
  status: 'recebido',
  category_id: 'cat',
  account_id: 'acc',
  payment_method: 'Pix',
  installment_no: null,
  installments_total: null,
  invoice_issued: true,
  personal: false,
  notes: null,
  source_kind: 'checkout',
  source_ref: 'abc',
  batch_id: 'b1',
  bank_description: 'PIX RECEBIDO',
  contract_role: 'novo',
  ...over,
})

describe('Projeção de lançamentos', () => {
  it('contrato em 5x: projeta as 4 parcelas seguintes, numeradas, e numera a origem 1/5', () => {
    const plan = planProjection(entry(), [], { everyMonths: 1, count: 4, numbered: true })
    expect(
      plan.rows.map((r) => [r.description, r.entry_date, r.installment_no, r.installments_total]),
    ).toEqual([
      ['Contrato Acme (2/5)', '2027-01-10', 2, 5],
      ['Contrato Acme (3/5)', '2027-02-10', 3, 5],
      ['Contrato Acme (4/5)', '2027-03-10', 4, 5],
      ['Contrato Acme (5/5)', '2027-04-10', 5, 5],
    ])
    expect(plan.rows.every((r) => r.status === 'a_receber' && r.amount_cents === 200_000)).toBe(true)
    expect(plan.renumbered).toMatchObject({
      id: 'e1',
      description: 'Contrato Acme (1/5)',
      installment_no: 1,
      installments_total: 5,
    })
  })

  it('continua a numeração de quem já é parcela, sem mexer na origem quando o total não muda', () => {
    const e = entry({ description: 'Contrato Acme (2/5)', installment_no: 2, installments_total: 5 })
    expect(defaultProjectionCount(e, 1)).toBe(3)
    const plan = planProjection(e, [], { everyMonths: 1, count: 3, numbered: true })
    expect(plan.rows.map((r) => r.description)).toEqual([
      'Contrato Acme (3/5)',
      'Contrato Acme (4/5)',
      'Contrato Acme (5/5)',
    ])
    expect(plan.renumbered).toBeNull()
  })

  it('conta de luz: 12 meses com o mesmo valor, programadas, sem numeração', () => {
    const luz = entry({
      kind: 'saida',
      description: 'Conta de luz',
      amount_cents: 31_250,
      entry_date: '2026-12-10',
      status: 'pago',
      source_kind: null,
      source_ref: null,
      contract_role: null,
    })
    const plan = planProjection(luz, [], { everyMonths: 1, count: 12, numbered: false })
    expect(plan.rows).toHaveLength(12)
    expect(plan.rows[0]).toMatchObject({
      description: 'Conta de luz',
      entry_date: '2027-01-10',
      status: 'programado',
      installment_no: null,
    })
    expect(plan.rows[11]!.entry_date).toBe('2027-12-10')
    expect(plan.renumbered).toBeNull()
  })

  it('renovação anual: uma cópia, no mesmo mês do ano seguinte', () => {
    const plan = planProjection(entry({ description: 'Renovação anual' }), [], {
      everyMonths: 12,
      count: 1,
      numbered: false,
    })
    expect(plan.rows.map((r) => r.entry_date)).toEqual(['2027-12-10'])
    // venda nova vira automático na cópia: o sistema decide se é renovação ou contrato novo
    expect(plan.rows[0]!.contract_role).toBeNull()
  })

  it('o dia 31 não escorrega depois de fevereiro', () => {
    expect(projectionDates({ entry_date: '2026-12-31' }, { everyMonths: 1, count: 4 })).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
    ])
  })

  it('não copia identificadores nem dados de origem automática', () => {
    const [row] = planProjection(entry(), [], { everyMonths: 1, count: 1, numbered: false }).rows
    expect(row).toMatchObject({
      source_kind: null,
      source_ref: null,
      batch_id: null,
      bank_description: null,
      invoice_issued: null,
    })
    expect(row).not.toHaveProperty('id')
  })

  it('pula o mês que já tem o mesmo lançamento (rodar de novo não duplica)', () => {
    const feb = entry({
      id: 'x',
      description: 'Contrato Acme (3/5)',
      entry_date: '2027-02-15',
      installment_no: 3,
      installments_total: 5,
    })
    const plan = planProjection(entry(), [feb], { everyMonths: 1, count: 4, numbered: true })
    expect(plan.rows.map((r) => r.entry_date)).toEqual(['2027-01-10', '2027-03-10', '2027-04-10'])
    expect(plan.skipped.map((r) => r.entry_date)).toEqual(['2027-02-10'])
  })

  it('limita a quantidade a 60 e a pelo menos 1', () => {
    expect(planProjection(entry(), [], { everyMonths: 1, count: 500, numbered: false }).rows).toHaveLength(60)
    expect(planProjection(entry(), [], { everyMonths: 1, count: 0, numbered: false }).rows).toHaveLength(1)
  })

  it('tira só o "(n/m)" do final da descrição', () => {
    expect(baseDescription('Plano (Pro) (2/5)')).toBe('Plano (Pro)')
    expect(baseDescription('Plano')).toBe('Plano')
  })
})
