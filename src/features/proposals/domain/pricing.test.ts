import { describe, expect, it } from 'vitest'
import { groupByLine, itemTotalCents, proposalTotals } from './pricing'
import { item } from '../testing/fakes'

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
})
