import {
  assignableModels,
  effectiveModel,
  modelKey,
  modelLabel,
  parseModelKey,
  purposesUsing,
  type AiCenter,
} from './ai-center'
import { checkAssignable, checkDisable, parseApiKey } from './validation'
import { model, provider, sampleCenter } from '../testing/fakes'

const GPT_A = { provider: 'openai', modelId: 'gpt-a' }
const GPT_B = { provider: 'openai', modelId: 'gpt-b' }

const withAssignments = (assignments: AiCenter['assignments'], overrides: Partial<AiCenter> = {}) =>
  sampleCenter({ assignments, ...overrides })

describe('modelo de cada uso (espelho de public.ai_model_for)', () => {
  it('sem escolha alguma, ninguém responde', () => {
    expect(effectiveModel(sampleCenter(), 'propostas.resumo')).toBeNull()
  })

  it('uso sem modelo próprio cai no padrão', () => {
    const center = withAssignments([{ purpose: 'padrao', model: GPT_A }])
    expect(effectiveModel(center, 'propostas.resumo')).toMatchObject({ model: GPT_A, source: 'padrao' })
    expect(effectiveModel(center, 'padrao')).toMatchObject({ model: GPT_A, source: 'padrao' })
  })

  it('modelo próprio vence o padrão', () => {
    const center = withAssignments([
      { purpose: 'padrao', model: GPT_A },
      { purpose: 'propostas.resumo', model: GPT_B },
    ])
    expect(effectiveModel(center, 'propostas.resumo')).toMatchObject({ model: GPT_B, source: 'proprio' })
  })

  it('modelo desabilitado ou de provedor desconectado não responde', () => {
    const disabled = withAssignments(
      [
        { purpose: 'padrao', model: GPT_A },
        { purpose: 'propostas.resumo', model: GPT_B },
      ],
      { models: [model(), model({ modelId: 'gpt-b', enabled: false })] },
    )
    expect(effectiveModel(disabled, 'propostas.resumo')).toMatchObject({ model: GPT_A, source: 'padrao' })

    const offline = withAssignments([{ purpose: 'padrao', model: GPT_A }], {
      providers: [provider({ connected: false })],
    })
    expect(effectiveModel(offline, 'padrao')).toBeNull()
    expect(assignableModels(offline)).toEqual([])
  })

  it('quem usa um modelo, e se ele pode ser desabilitado ou escolhido', () => {
    const center = withAssignments([{ purpose: 'propostas.resumo', model: GPT_B }])
    expect(purposesUsing(center, GPT_B).map((p) => p.key)).toEqual(['propostas.resumo'])
    expect(checkDisable(center, GPT_B)).toMatchObject({ ok: false, error: { code: 'model-in-use' } })
    expect(checkDisable(center, GPT_A)).toEqual({ ok: true, value: undefined })
    expect(checkAssignable(center, { provider: 'anthropic', modelId: 'claude-a' })).toMatchObject({
      ok: false,
    })
    expect(checkAssignable(center, GPT_A).ok).toBe(true)
  })

  it('chave de seleção ida e volta; rótulo legível', () => {
    expect(parseModelKey(modelKey({ provider: 'nvidia', modelId: 'meta/llama-3' }))).toEqual({
      provider: 'nvidia',
      modelId: 'meta/llama-3',
    })
    expect(parseModelKey('sem-barra')).toBeNull()
    expect(parseModelKey('openai/')).toBeNull()
    expect(modelLabel(sampleCenter(), GPT_A)).toBe('OpenAI · gpt-a')
  })
})

describe('chave de API', () => {
  it('aceita a chave aparada e recusa vazia ou com espaço', () => {
    expect(parseApiKey('  sk-12345678 ')).toEqual({ ok: true, value: 'sk-12345678' })
    expect(parseApiKey('')).toMatchObject({ ok: false, error: { code: 'api-key-required' } })
    expect(parseApiKey('sk 12345678')).toMatchObject({ ok: false, error: { code: 'api-key-invalid' } })
  })
})
