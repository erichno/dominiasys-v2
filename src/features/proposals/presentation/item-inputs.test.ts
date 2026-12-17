import { describe, expect, it } from 'vitest'
import {
  blankItem,
  blankStep,
  cloneItem,
  rowLabel,
  rowTotal,
  stepRowTotal,
  toInputs,
  totalsOf,
  type ItemInput,
} from './item-inputs'
import { EMPTY_PROPOSAL_DRAFT } from '../domain/proposal'
import { item, step } from '../testing/fakes'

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

  describe('etapas', () => {
    const withSteps = row({
      alternative: true,
      steps: [
        { ...blankStep(), title: 'Dev', quantity: '20', unitPrice: '150,00' },
        { ...blankStep(), title: 'Suporte', billing: 'mensal', quantity: '1', unitPrice: '2.000,00' },
      ],
    })

    it('total da etapa: quantidade × valor; inválido conta 0', () => {
      expect(stepRowTotal({ ...blankStep(), quantity: '1,5', unitPrice: '100,00' })).toBe(15000)
      expect(stepRowTotal({ ...blankStep(), quantity: 'x', unitPrice: '100,00' })).toBe(0)
      expect(stepRowTotal({ ...blankStep(), quantity: '2', unitPrice: 'abc' })).toBe(0)
    })

    it('o valor da linha com etapas é a soma delas, separando o mensal', () => {
      expect(rowLabel(withSteps)).toBe('R$ 3.000,00 + R$ 2.000,00/mês')
      expect(rowLabel(row({ billing: 'mensal', quantity: '2', unitPrice: '10,00' }))).toBe('R$ 20,00/mês')
    })

    it('a soma da proposta usa as etapas e ignora a linha com etapa inválida', () => {
      expect(totalsOf([{ ...withSteps, alternative: false }], '')).toMatchObject({
        upfrontCents: 300000,
        monthlyCents: 200000,
      })
      // plano alternativo só soma depois de escolhido
      expect(totalsOf([withSteps], '').upfrontCents).toBe(0)
      const broken = row({ steps: [{ ...blankStep(), quantity: 'x', unitPrice: '10' }] })
      expect(totalsOf([broken], '').upfrontCents).toBe(0)
    })

    it('carrega as etapas do rascunho como texto', () => {
      const [loaded] = toInputs({
        ...EMPTY_PROPOSAL_DRAFT,
        items: [item({ steps: [step({ quantity: 1.5, unitCents: 15000, description: 'Entrevistas' })] })],
      })
      expect(loaded?.steps).toMatchObject([
        { quantity: '1,5', unitPrice: '150,00', description: 'Entrevistas' },
      ])
    })

    it('duplicar copia as etapas com chaves novas e marca o nome como cópia', () => {
      const copy = cloneItem({ ...withSteps, title: 'Plano Essencial' })
      expect(copy.title).toBe('Plano Essencial (cópia)')
      expect(copy.key).not.toBe(withSteps.key)
      expect(copy.steps.map((s) => s.title)).toEqual(['Dev', 'Suporte'])
      expect(copy.steps.every((s, i) => s.key !== withSteps.steps[i]?.key)).toBe(true)
    })
  })
})
