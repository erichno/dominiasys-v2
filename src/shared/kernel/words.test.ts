import { describe, expect, it } from 'vitest'
import { centsToWords, countInWords, numberToWords } from './words'

describe('numberToWords', () => {
  it.each([
    [0, 'zero'],
    [5, 'cinco'],
    [13, 'treze'],
    [21, 'vinte e um'],
    [100, 'cem'],
    [101, 'cento e um'],
    [166, 'cento e sessenta e seis'],
    [1000, 'mil'],
    [1100, 'mil e cem'],
    [1234, 'mil duzentos e trinta e quatro'],
    [2050, 'dois mil e cinquenta'],
    [24900, 'vinte e quatro mil e novecentos'],
    [100000, 'cem mil'],
    [101000, 'cento e um mil'],
    [1_000_000, 'um milhão'],
    [2_500_000, 'dois milhões e quinhentos mil'],
    [1_000_001, 'um milhão e um'],
  ])('%i → %s', (value, expected) => expect(numberToWords(value)).toBe(expected))

  it('devolve os dígitos quando está fora do alcance', () => {
    expect(numberToWords(-1)).toBe('-1')
    expect(numberToWords(1.5)).toBe('1.5')
  })
})

describe('centsToWords', () => {
  it.each([
    [2_490_000, 'vinte e quatro mil e novecentos reais'],
    [498_000, 'quatro mil novecentos e oitenta reais'],
    [100, 'um real'],
    [50, 'cinquenta centavos'],
    [101, 'um real e um centavo'],
    [60_050, 'seiscentos reais e cinquenta centavos'],
    [0, 'zero real'],
    [100_000_000, 'um milhão de reais'],
  ])('%i → %s', (value, expected) => expect(centsToWords(value)).toBe(expected))
})

describe('countInWords', () => {
  it('formato de contrato', () => expect(countInWords(5)).toBe('5 (cinco)'))
})
