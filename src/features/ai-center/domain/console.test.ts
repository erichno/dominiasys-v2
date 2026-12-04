import { budgetLevel, parseBudget } from './consumption'
import { parseDecimal, parsePrice, priceFor, type PriceDraft } from './pricing'
import { parsePromptText, promptView } from './prompts'
import { samplePrice } from '../testing/fakes'

describe('preços', () => {
  const prices = [
    samplePrice({ modelPrefix: 'gpt-5', inputUsdPerMTok: 1 }),
    samplePrice({ modelPrefix: 'gpt-5-mini', inputUsdPerMTok: 0.25 }),
    samplePrice({ provider: 'nvidia', modelPrefix: '', free: true }),
  ]

  it('vale o prefixo mais longo do mesmo provedor; "" cobre o provedor todo', () => {
    expect(priceFor(prices, { provider: 'openai', modelId: 'GPT-5-mini-2026' })?.inputUsdPerMTok).toBe(0.25)
    expect(priceFor(prices, { provider: 'openai', modelId: 'gpt-5.4' })?.inputUsdPerMTok).toBe(1)
    expect(priceFor(prices, { provider: 'nvidia', modelId: 'qualquer/modelo' })?.free).toBe(true)
    expect(priceFor(prices, { provider: 'openai', modelId: 'o3' })).toBeNull()
    expect(priceFor(prices, { provider: 'anthropic', modelId: 'gpt-5' })).toBeNull()
  })

  it('aceita vírgula ou ponto decimal', () => {
    expect(parseDecimal('2,50')).toBe(2.5)
    expect(parseDecimal(' 0.075 ')).toBe(0.075)
    expect(parseDecimal('-1')).toBeNull()
    expect(parseDecimal('abc')).toBeNull()
  })

  const draft: PriceDraft = {
    provider: 'openai',
    modelPrefix: ' gpt-x ',
    input: '1,25',
    output: '10',
    free: false,
    note: '',
    sourceUrl: '',
    checkedOn: '2026-12-01',
  }

  it('valida o formulário de preço', () => {
    expect(parsePrice(draft)).toMatchObject({
      ok: true,
      value: { modelPrefix: 'gpt-x', inputUsdPerMTok: 1.25, outputUsdPerMTok: 10, sourceUrl: null },
    })
    expect(parsePrice({ ...draft, input: '', free: true })).toMatchObject({
      ok: true,
      value: { inputUsdPerMTok: 0, outputUsdPerMTok: 0, free: true },
    })
    expect(parsePrice({ ...draft, input: 'caro' }).ok).toBe(false)
    expect(parsePrice({ ...draft, modelPrefix: 'gpt x' }).ok).toBe(false)
    expect(parsePrice({ ...draft, sourceUrl: 'http://inseguro' }).ok).toBe(false)
    expect(parsePrice({ ...draft, checkedOn: '' }).ok).toBe(false)
  })
})

describe('orçamento', () => {
  it('nível: sem orçamento, ok, atenção (80%) e estourado', () => {
    const budget = { monthlyUsd: 10, block: false, usdBrl: 5 }
    expect(budgetLevel(5, { ...budget, monthlyUsd: null }).level).toBe('sem_orcamento')
    expect(budgetLevel(5, budget)).toEqual({ level: 'ok', ratio: 0.5 })
    expect(budgetLevel(8, budget).level).toBe('atencao')
    expect(budgetLevel(10, budget).level).toBe('estourado')
  })

  it('formulário: em branco = sem limite; bloquear exige orçamento; cotação obrigatória', () => {
    expect(parseBudget({ monthly: '', block: false, usdBrl: '5,50' })).toEqual({
      ok: true,
      value: { monthlyUsd: null, block: false, usdBrl: 5.5 },
    })
    expect(parseBudget({ monthly: '50', block: true, usdBrl: '5' })).toMatchObject({
      ok: true,
      value: { monthlyUsd: 50 },
    })
    expect(parseBudget({ monthly: '', block: true, usdBrl: '5' }).ok).toBe(false)
    expect(parseBudget({ monthly: '0', block: false, usdBrl: '5' }).ok).toBe(false)
    expect(parseBudget({ monthly: '10', block: false, usdBrl: '' }).ok).toBe(false)
  })
})

describe('prompts', () => {
  const purpose = { key: 'propostas.resumo', defaultPrompt: 'Resuma.' }

  it('editado → padrão do uso → herdado', () => {
    const edited = [{ purpose: 'propostas.resumo', text: 'Resuma em 3 linhas.', updatedAt: '2026-12-01' }]
    expect(promptView(purpose, edited)).toMatchObject({ text: 'Resuma em 3 linhas.', source: 'editado' })
    expect(promptView(purpose, [])).toMatchObject({ text: 'Resuma.', source: 'padrao_do_uso' })
    expect(promptView({ ...purpose, defaultPrompt: null }, [])).toMatchObject({
      text: null,
      source: 'herdado',
    })
  })

  it('texto obrigatório e com limite', () => {
    expect(parsePromptText('  Seja breve.  ')).toEqual({ ok: true, value: 'Seja breve.' })
    expect(parsePromptText('   ').ok).toBe(false)
    expect(parsePromptText('x'.repeat(20_001)).ok).toBe(false)
  })
})
