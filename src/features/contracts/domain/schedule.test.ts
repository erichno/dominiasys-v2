import { describe, expect, it } from 'vitest'
import {
  installmentLines,
  installmentSchedule,
  installmentValueText,
  milestoneCount,
  milestoneDetail,
  milestoneSummary,
} from './schedule'

describe('installmentSchedule', () => {
  it('parcelas mensais iguais, no mesmo dia do mês', () => {
    const schedule = installmentSchedule(2490000, { installments: 5, firstDueOn: '2026-11-20' })
    expect(schedule.map((i) => [i.dueOn, i.cents])).toEqual([
      ['2026-11-20', 498000],
      ['2026-12-20', 498000],
      ['2027-01-20', 498000],
      ['2027-02-20', 498000],
      ['2027-03-20', 498000],
    ])
  })

  it('a sobra de centavos vai para a última parcela e a soma fecha o total', () => {
    const schedule = installmentSchedule(100000, { installments: 3, firstDueOn: '2026-01-31' })
    expect(schedule.map((i) => i.cents)).toEqual([33333, 33333, 33334])
    expect(schedule.reduce((sum, i) => sum + i.cents, 0)).toBe(100000)
    // dia 31 em fevereiro cai no último dia do mês
    expect(schedule[1]?.dueOn).toBe('2026-02-28')
    expect(installmentValueText(schedule)).toBe('R$ 333,33 (a última parcela é de R$ 333,34)')
  })

  it('sem valor ou sem parcelas, não há cronograma', () => {
    expect(installmentSchedule(0, { installments: 3, firstDueOn: '2026-01-01' })).toEqual([])
    expect(installmentSchedule(1000, { installments: 0, firstDueOn: '2026-01-01' })).toEqual([])
    expect(installmentValueText([])).toBe('')
  })

  it('escreve uma linha por parcela', () => {
    expect(installmentLines(installmentSchedule(20000, { installments: 2, firstDueOn: '2026-12-05' }))).toBe(
      '- 1ª parcela: 05/12/2026, R$ 100,00.\n- 2ª parcela: 05/01/2027, R$ 100,00.',
    )
  })
})

describe('marcos', () => {
  const milestones = [
    { name: 'Fundação', description: 'ambientes', delivery: 'base pronta' },
    { name: 'Entrega', description: 'testes', delivery: '' },
  ]

  it('resumo, detalhe e quantidade', () => {
    expect(milestoneSummary(milestones)).toBe('- **M1 – Fundação:** ambientes\n- **M2 – Entrega:** testes')
    expect(milestoneDetail(milestones)).toBe(
      '**M1 – Fundação:** ambientes\n\n**Entrega:** base pronta\n\n**M2 – Entrega:** testes',
    )
    expect(milestoneCount(milestones)).toBe('2 (dois)')
    expect(milestoneCount([])).toBe('')
  })
})
