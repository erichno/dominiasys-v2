import { describe, expect, it } from 'vitest'
import { blankItem, rowTotal, totalsOf, type ItemInput } from './item-inputs'

const row = (patch: Partial<ItemInput>): ItemInput => ({ ...blankItem(), title: 'Item', ...patch })

describe('item-inputs', () => {
  it('cada item em branco recebe uma chave própria', () => {
    expect(blankItem().key).not.toBe(blankItem().key)
  })

  it('total da linha: quantidade × valor unitário (vírgula decimal)', () => {
    expect(rowTotal(row({ quantity: '2', unitPrice: '1.500,00' }))).toBe(300000)
  })

  it('valor ainda inválido conta como 0 na tela', () => {
    expect(rowTotal(row({ quantity: 'abc', unitPrice: '10' }))).toBe(0)
  })

  it('totais: soma as linhas válidas e abate o desconto; ignora linha inválida e desconto inválido', () => {
    const rows = [row({ quantity: '1', unitPrice: '1.000,00' }), row({ quantity: 'x', unitPrice: '5' })]
    expect(totalsOf(rows, '100,00').totalCents).toBe(90000)
    expect(totalsOf(rows, 'lixo').totalCents).toBe(100000)
  })
})
