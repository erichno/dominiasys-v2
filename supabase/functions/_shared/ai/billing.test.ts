import { budgetRefusal, estimateCost, estimateTranscriptionCost } from './billing.ts'
import { AiError } from './domain.ts'
import { resolveSystemPrompt } from './prompts.ts'

const PRICE = { inputUsdPerMTok: 3, outputUsdPerMTok: 15, free: false }

describe('custo estimado', () => {
  it('tokens × preço por milhão, com 6 casas', () => {
    expect(estimateCost(PRICE, { input: 1234, output: 567 })).toEqual({
      costUsd: 0.012207,
      priceSource: 'tabela',
    })
  })

  it('gratuito, sem preço e sem tokens informados', () => {
    expect(estimateCost({ ...PRICE, free: true }, null)).toEqual({ costUsd: 0, priceSource: 'gratis' })
    expect(estimateCost(null, { input: 1, output: 1 })).toEqual({
      costUsd: null,
      priceSource: 'desconhecido',
    })
    expect(estimateCost(PRICE, null)).toEqual({ costUsd: null, priceSource: 'sem_estimativa' })
  })

  it('transcrição: só sabe quando é gratuita', () => {
    expect(estimateTranscriptionCost(PRICE)).toEqual({ costUsd: null, priceSource: 'sem_estimativa' })
    expect(estimateTranscriptionCost({ ...PRICE, free: true })).toEqual({ costUsd: 0, priceSource: 'gratis' })
  })
})

describe('freio do orçamento', () => {
  it('só barra com bloqueio ligado, orçamento definido e gasto atingido', () => {
    expect(budgetRefusal({ limitUsd: null, block: true, spentUsd: 99 })).toBeNull()
    expect(budgetRefusal({ limitUsd: 10, block: false, spentUsd: 99 })).toBeNull()
    expect(budgetRefusal({ limitUsd: 10, block: true, spentUsd: 9.99 })).toBeNull()
    expect(budgetRefusal({ limitUsd: 10, block: true, spentUsd: 10 })).toBeInstanceOf(AiError)
  })
})

describe('prompt de sistema', () => {
  it('o do uso, senão o do código, senão o do padrão; nenhum = erro', () => {
    expect(resolveSystemPrompt({ own: ' Uso ', fallback: 'Padrão' }, 'Código')).toBe('Uso')
    expect(resolveSystemPrompt({ own: null, fallback: 'Padrão' }, 'Código')).toBe('Código')
    expect(resolveSystemPrompt({ own: '  ', fallback: 'Padrão' }, '')).toBe('Padrão')
    expect(resolveSystemPrompt({ own: null, fallback: null })).toBeInstanceOf(AiError)
  })
})
