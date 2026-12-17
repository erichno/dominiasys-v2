import { describe, expect, it } from 'vitest'
import { groupByLine, itemInvestment, itemTotalCents, proposalTotals, splitPlans } from './pricing'
import { item, step } from '../testing/fakes'

describe('pricing', () => {
  it('multiplica quantidade por valor unitário (com arredondamento em centavos)', () => {
    expect(itemTotalCents(item({ quantity: 10, unitCents: 30000 }))).toBe(300000)
    expect(itemTotalCents(item({ quantity: 1.5, unitCents: 3333 }))).toBe(5000)
  })

  it('separa o valor inicial (único + hora) da recorrência mensal', () => {
    const totals = proposalTotals(
      [
        item({ billing: 'unico', quantity: 1, unitCents: 500000 }),
        item({ billing: 'hora', quantity: 10, unitCents: 30000 }),
        item({ billing: 'mensal', quantity: 12, unitCents: 90000 }),
      ],
      100000,
    )
    expect(totals).toEqual({
      upfrontCents: 800000,
      monthlyCents: 1080000,
      discountCents: 100000,
      totalCents: 700000,
    })
  })

  it('o desconto nunca deixa o total negativo', () => {
    const totals = proposalTotals([item({ unitCents: 10000 })], 999999)
    expect(totals).toMatchObject({ discountCents: 10000, totalCents: 0 })
  })

  it('agrupa por linha de negócio na ordem de aparição', () => {
    const groups = groupByLine([
      item({ line: 'solutions', title: 'A' }),
      item({ line: 'consulting', title: 'B' }),
      item({ line: 'solutions', title: 'C' }),
    ])
    expect(groups.map((g) => [g.line, g.items.map((i) => i.title)])).toEqual([
      ['solutions', ['A', 'C']],
      ['consulting', ['B']],
    ])
  })

  it('planos alternativos só entram na soma quando um é escolhido', () => {
    const items = [
      item({ billing: 'unico', unitCents: 100000 }),
      item({ billing: 'mensal', unitCents: 60000, alternative: true }),
      item({ billing: 'mensal', unitCents: 90000, alternative: true }),
    ]
    expect(proposalTotals(items, 0)).toMatchObject({ upfrontCents: 100000, monthlyCents: 0 })
    expect(proposalTotals(items, 0, 2)).toMatchObject({ upfrontCents: 100000, monthlyCents: 90000 })
    // escolher uma posição que não é plano não soma nada a mais
    expect(proposalTotals(items, 0, 0)).toMatchObject({ monthlyCents: 0 })
  })

  it('separa itens fixos e planos, guardando a posição de cada um', () => {
    const items = [item({ title: 'A' }), item({ title: 'B', alternative: true }), item({ title: 'C' })]
    const { fixed, plans } = splitPlans(items)
    expect(fixed.map((e) => [e.item.title, e.index])).toEqual([
      ['A', 0],
      ['C', 2],
    ])
    expect(plans.map((e) => [e.item.title, e.index])).toEqual([['B', 1]])
  })

  describe('itens com etapas', () => {
    const essencial = item({
      title: 'Essencial',
      alternative: true,
      steps: [step({ quantity: 20, unitCents: 15000 }), step({ quantity: 80, unitCents: 15000 })],
    })
    const completo = item({
      title: 'Completo',
      alternative: true,
      steps: [
        step({ quantity: 30, unitCents: 15000 }),
        step({ billing: 'unico', quantity: 1, unitCents: 500000 }),
        step({ billing: 'mensal', quantity: 1, unitCents: 200000 }),
      ],
    })

    it('o valor do item é a soma das etapas, cada uma na sua cobrança', () => {
      expect(itemInvestment(essencial)).toEqual({ upfrontCents: 1_500_000, monthlyCents: 0 })
      expect(itemInvestment(completo)).toEqual({ upfrontCents: 950_000, monthlyCents: 200_000 })
      expect(itemTotalCents(completo)).toBe(1_150_000)
    })

    it('ignora quantidade e valor do próprio item quando há etapas', () => {
      const withSteps = item({ quantity: 99, unitCents: 99999, billing: 'mensal', steps: [step()] })
      expect(itemInvestment(withSteps)).toEqual({ upfrontCents: 150_000, monthlyCents: 0 })
    })

    it('na proposta, só o plano escolhido soma (com suas etapas); fixo com etapas soma sempre', () => {
      const fixed = item({ steps: [step({ quantity: 10, unitCents: 10000 })] })
      const items = [fixed, essencial, completo]
      expect(proposalTotals(items, 0)).toMatchObject({ upfrontCents: 100_000, monthlyCents: 0 })
      expect(proposalTotals(items, 0, 2)).toMatchObject({ upfrontCents: 1_050_000, monthlyCents: 200_000 })
      expect(proposalTotals(items, 50_000, 1)).toMatchObject({
        upfrontCents: 1_600_000,
        totalCents: 1_550_000,
      })
    })

    it('item sem etapas continua valendo quantidade × valor', () => {
      expect(itemInvestment(item({ billing: 'mensal', quantity: 3, unitCents: 1000 }))).toEqual({
        upfrontCents: 0,
        monthlyCents: 3000,
      })
    })
  })
})
