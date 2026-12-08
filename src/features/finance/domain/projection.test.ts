import { describe, expect, it } from 'vitest'
import type { FinEntry } from './finance'
import { baseDescription, planInstallments, planProjection, projectionDates } from './projection'

const entry = (over: Partial<FinEntry> = {}): FinEntry => ({
  id: 'e1',
  kind: 'entrada',
  description: 'Contrato Acme',
  amount_cents: 200_000,
  entry_date: '2026-11-10',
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

/** Série já lançada: parcelas 1..n do total t, uma por mês a partir de novembro. */
const series = (n: number, total: number, statusDone = 1): FinEntry[] =>
  Array.from({ length: n }, (_, i) =>
    entry({
      id: `p${i + 1}`,
      description: `Contrato Acme (${i + 1}/${total})`,
      entry_date: `2026-${String(11 + i > 12 ? 11 + i - 12 : 11 + i).padStart(2, '0')}-10`,
      installment_no: i + 1,
      installments_total: total,
      status: i < statusDone ? 'recebido' : 'a_receber',
    }),
  )

describe('Projetar (sem numerar)', () => {
  it('conta de internet de novembro: 12 meses seguintes, programadas, mesmo valor', () => {
    const net = entry({
      kind: 'saida',
      description: 'Internet',
      amount_cents: 12_990,
      status: 'pago',
      source_kind: null,
      source_ref: null,
      contract_role: null,
    })
    const { rows } = planProjection(net, [], { everyMonths: 1, count: 12 })
    expect(rows).toHaveLength(12)
    expect(rows[0]).toMatchObject({
      description: 'Internet',
      entry_date: '2026-12-10',
      status: 'programado',
      installment_no: null,
    })
    expect(rows[11]!.entry_date).toBe('2027-11-10')
  })

  it('"daqui a 6 meses": uma cópia, a cada 6 meses', () => {
    const { rows } = planProjection(entry({ description: 'Renovação' }), [], { everyMonths: 6, count: 1 })
    expect(rows.map((r) => r.entry_date)).toEqual(['2027-05-10'])
    expect(rows[0]!.contract_role).toBeNull()
  })

  it('renovação anual: mesmo mês do ano seguinte', () => {
    const { rows } = planProjection(entry(), [], { everyMonths: 12, count: 1 })
    expect(rows.map((r) => r.entry_date)).toEqual(['2027-11-10'])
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
    const [row] = planProjection(entry(), [], { everyMonths: 1, count: 1 }).rows
    expect(row).toMatchObject({
      source_kind: null,
      source_ref: null,
      batch_id: null,
      bank_description: null,
      invoice_issued: null,
    })
    expect(row).not.toHaveProperty('id')
  })

  it('pula o mês que já tem o mesmo lançamento e limita a 60', () => {
    const jan = entry({ id: 'x', entry_date: '2027-01-20' })
    const plan = planProjection(entry(), [jan], { everyMonths: 1, count: 3 })
    expect(plan.rows.map((r) => r.entry_date)).toEqual(['2026-12-10', '2027-02-10'])
    expect(plan.skipped.map((r) => r.entry_date)).toEqual(['2027-01-10'])
    expect(planProjection(entry(), [], { everyMonths: 1, count: 500 }).rows).toHaveLength(60)
  })
})

describe('Parcelar um lançamento já feito', () => {
  it('pagamento de novembro vira a parcela 1 de 5: cria 2/5 a 5/5 nos meses seguintes', () => {
    const plan = planInstallments(entry(), [], { no: 1, total: 5 })
    expect(plan.error).toBeNull()
    expect(plan.description).toBe('Contrato Acme (1/5)')
    expect(
      plan.create.map((r) => [r.description, r.entry_date, r.installment_no, r.installments_total]),
    ).toEqual([
      ['Contrato Acme (2/5)', '2026-12-10', 2, 5],
      ['Contrato Acme (3/5)', '2027-01-10', 3, 5],
      ['Contrato Acme (4/5)', '2027-02-10', 4, 5],
      ['Contrato Acme (5/5)', '2027-03-10', 5, 5],
    ])
    expect(plan.create.every((r) => r.status === 'a_receber' && r.amount_cents === 200_000)).toBe(true)
    expect(plan.create[0]!.source_kind).toBeNull()
  })

  it('corrigir de 5 para 6: cria só a 6/6 e renomeia as irmãs para /6', () => {
    const all = series(5, 5)
    const plan = planInstallments(all[0]!, all, { no: 1, total: 6 })
    expect(plan.create.map((r) => [r.description, r.entry_date])).toEqual([
      ['Contrato Acme (6/6)', '2027-04-10'],
    ])
    expect(plan.update.map((r) => r.description)).toEqual([
      'Contrato Acme (2/6)',
      'Contrato Acme (3/6)',
      'Contrato Acme (4/6)',
      'Contrato Acme (5/6)',
    ])
    expect(plan.update.every((r) => r.installments_total === 6 && r.id)).toBe(true)
    expect(plan.remove).toHaveLength(0)
  })

  it('corrigir de 5 para 4: apaga a 5/5 em aberto e renomeia as outras', () => {
    const all = series(5, 5)
    const plan = planInstallments(all[0]!, all, { no: 1, total: 4 })
    expect(plan.remove.map((e) => e.id)).toEqual(['p5'])
    expect(plan.update.map((r) => r.description)).toEqual([
      'Contrato Acme (2/4)',
      'Contrato Acme (3/4)',
      'Contrato Acme (4/4)',
    ])
    expect(plan.create).toHaveLength(0)
  })

  it('parcela além do novo total que já foi recebida não é apagada', () => {
    const all = series(5, 5, 5)
    const plan = planInstallments(all[0]!, all, { no: 1, total: 4 })
    expect(plan.remove).toHaveLength(0)
    expect(plan.kept.map((e) => e.id)).toEqual(['p5'])
  })

  it('editando uma parcela do meio (3 de 5): cria só as de depois', () => {
    const plan = planInstallments(entry({ entry_date: '2027-01-10' }), [], { no: 3, total: 5 })
    expect(plan.create.map((r) => r.description)).toEqual(['Contrato Acme (4/5)', 'Contrato Acme (5/5)'])
  })

  it('recusa quando já existe outra parcela com o mesmo número', () => {
    const all = series(3, 5)
    const plan = planInstallments(entry({ id: 'novo', description: 'Contrato Acme' }), all, {
      no: 2,
      total: 5,
    })
    expect(plan.error).toMatch(/Já existe a parcela 2/)
    expect(plan.create).toHaveLength(0)
  })

  it('não mistura séries de outro cliente, conta ou tipo', () => {
    const other = entry({
      id: 'o1',
      description: 'Contrato Beta (2/5)',
      installment_no: 2,
      installments_total: 5,
    })
    const plan = planInstallments(entry(), [other], { no: 1, total: 5 })
    expect(plan.create).toHaveLength(4)
    expect(plan.update).toHaveLength(0)
  })

  it('valida: pelo menos 2 parcelas e a atual dentro do total', () => {
    expect(planInstallments(entry(), [], { no: 1, total: 1 }).error).toBeTruthy()
    expect(planInstallments(entry(), [], { no: 6, total: 5 }).error).toBeTruthy()
  })

  it('funciona igual para saídas', () => {
    const plan = planInstallments(entry({ kind: 'saida', status: 'pago', description: 'Notebook' }), [], {
      no: 1,
      total: 3,
    })
    expect(plan.create.map((r) => r.status)).toEqual(['programado', 'programado'])
  })
})

describe('baseDescription', () => {
  it('tira só o "(n/m)" do final', () => {
    expect(baseDescription('Plano (Pro) (2/5)')).toBe('Plano (Pro)')
    expect(baseDescription('Plano')).toBe('Plano')
  })
})
