import { describe, expect, it } from 'vitest'
import {
  addMonths,
  centsToInput,
  formatCents,
  formatIsoDate,
  longDate,
  parseMoneyToCents,
  todayIso,
} from './money'

describe('money', () => {
  it('formata centavos em reais', () => {
    expect(formatCents(123456)).toBe('R$ 1.234,56')
    expect(formatCents(0)).toBe('R$ 0,00')
  })

  it('lê o que a pessoa digita', () => {
    expect(parseMoneyToCents('1.234,56')).toBe(123456)
    expect(parseMoneyToCents('1234,5')).toBe(123450)
    expect(parseMoneyToCents('1234')).toBe(123400)
    expect(parseMoneyToCents('R$ 10,00')).toBe(1000)
    expect(parseMoneyToCents('')).toBe(0)
  })

  it('recusa valor inválido ou negativo', () => {
    for (const bad of ['abc', '-5', '1,234', '12,345', '1.23.4', '1,2,3'])
      expect(parseMoneyToCents(bad)).toBeNull()
  })

  it('volta para o formato de edição', () => {
    expect(centsToInput(123450)).toBe('1234,50')
    expect(parseMoneyToCents(centsToInput(99))).toBe(99)
  })

  it('datas em formato brasileiro, sem fuso', () => {
    expect(formatIsoDate('2026-12-04')).toBe('04/12/2026')
    expect(formatIsoDate('2026-12-04T23:30:00Z')).toBe('04/12/2026')
    expect(formatIsoDate(null)).toBe('')
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
})

describe('datas por extenso e meses', () => {
  it('escreve a data por extenso', () => {
    expect(longDate('2026-12-04')).toBe('4 de dezembro de 2026')
    expect(longDate('2026-13-04')).toBe('')
    expect(longDate('')).toBe('')
  })

  it('soma meses mantendo o dia, ou o último dia do mês', () => {
    expect(addMonths('2026-11-20', 1)).toBe('2026-12-20')
    expect(addMonths('2026-11-20', 4)).toBe('2027-03-20')
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonths('2026-12-15', 2)).toBe('2027-02-15')
    expect(addMonths('x', 1)).toBe('')
  })
})
