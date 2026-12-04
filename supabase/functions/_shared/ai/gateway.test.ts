import { AiError, type AiProviderId, type CompletionRequest, type ModelRef } from './domain.ts'
import { createAiGateway } from './gateway.ts'
import type { AiConfigStore, ProviderAdapter, ProviderAdapters, UsageEntry, UsageRecorder } from './ports.ts'

const GPT: ModelRef = { provider: 'openai', modelId: 'gpt-a' }
const REQUEST: CompletionRequest = { system: 'Seja breve.', user: 'Olá' }

class FakeConfig implements AiConfigStore {
  models: Record<string, ModelRef | null> = { padrao: GPT }
  keys: Partial<Record<AiProviderId, string>> = { openai: 'sk-test' }
  async modelFor(purpose: string) {
    return this.models[purpose] ?? this.models.padrao ?? null
  }
  async apiKey(provider: AiProviderId) {
    return this.keys[provider] ?? null
  }
}

class FakeUsage implements UsageRecorder {
  readonly entries: UsageEntry[] = []
  async record(entry: UsageEntry) {
    this.entries.push(entry)
  }
}

function fakeProvider(id: AiProviderId, answer: () => Promise<{ text: string }>) {
  const calls: { key: string; model: string; request: CompletionRequest }[] = []
  const adapter: ProviderAdapter = {
    id,
    listModels: async () => [],
    async complete(key, model, request) {
      calls.push({ key, model, request })
      const { text } = await answer()
      return { text, usage: { input: 10, output: 2 } }
    },
  }
  return { adapter, calls }
}

function setup(answer: () => Promise<{ text: string }> = async () => ({ text: 'Oi!' })) {
  const config = new FakeConfig()
  const usage = new FakeUsage()
  const openai = fakeProvider('openai', answer)
  const anthropic = fakeProvider('anthropic', answer)
  const providers = { openai: openai.adapter, anthropic: anthropic.adapter } as unknown as ProviderAdapters
  let clock = 1000
  const gateway = createAiGateway({ config, usage, providers, now: () => (clock += 25) })
  return { gateway, config, usage, openai, anthropic }
}

describe('gateway de IA', () => {
  it('usa o modelo do uso, com a chave do provedor, e registra a chamada', async () => {
    const { gateway, openai, usage } = setup()
    const result = await gateway.complete({ purpose: 'propostas.resumo', actorId: 'u1' }, REQUEST)
    expect(result).toEqual({ text: 'Oi!', model: GPT, usage: { input: 10, output: 2 } })
    expect(openai.calls[0]).toMatchObject({ key: 'sk-test', model: 'gpt-a', request: { maxTokens: 2048 } })
    expect(usage.entries).toEqual([
      expect.objectContaining({
        purpose: 'propostas.resumo',
        ok: true,
        actorId: 'u1',
        durationMs: 25,
        error: null,
      }),
    ])
  })

  it('cada uso pode ter o seu modelo (trocar não muda quem chama)', async () => {
    const { gateway, config, anthropic } = setup()
    config.models['contratos.revisao'] = { provider: 'anthropic', modelId: 'claude-x' }
    config.keys.anthropic = 'sk-ant'
    const result = await gateway.complete({ purpose: 'contratos.revisao' }, REQUEST)
    expect(result.model).toEqual({ provider: 'anthropic', modelId: 'claude-x' })
    expect(anthropic.calls[0]?.key).toBe('sk-ant')
  })

  it('sem modelo configurado: erro claro, sem chamar provedor', async () => {
    const { gateway, config, openai } = setup()
    config.models = {}
    await expect(gateway.complete({ purpose: 'padrao' }, REQUEST)).rejects.toMatchObject({ status: 409 })
    expect(await gateway.isAvailable('padrao')).toBe(false)
    expect(openai.calls).toEqual([])
  })

  it('sem chave do provedor: erro claro', async () => {
    const { gateway, config } = setup()
    config.keys = {}
    await expect(gateway.complete({ purpose: 'padrao' }, REQUEST)).rejects.toThrow(/chave do provedor/)
  })

  it('recusa uso inválido e pedido vazio', async () => {
    const { gateway } = setup()
    await expect(gateway.complete({ purpose: 'Não Vale' }, REQUEST)).rejects.toMatchObject({ status: 400 })
    await expect(gateway.complete({ purpose: 'padrao' }, { ...REQUEST, user: '  ' })).rejects.toBeInstanceOf(
      AiError,
    )
    expect(await gateway.isAvailable('Não Vale')).toBe(false)
  })

  it('falha do provedor é registrada e repassada; erro desconhecido vira mensagem genérica', async () => {
    const known = setup(async () => {
      throw new AiError('O provedor limitou o uso.', 429)
    })
    await expect(known.gateway.complete({ purpose: 'padrao' }, REQUEST)).rejects.toMatchObject({
      status: 429,
    })
    expect(known.usage.entries[0]).toMatchObject({
      ok: false,
      error: 'O provedor limitou o uso.',
      usage: null,
    })

    const unknown = setup(async () => {
      throw new TypeError('boom sk-test')
    })
    const failure = await unknown.gateway.complete({ purpose: 'padrao' }, REQUEST).catch((e: unknown) => e)
    expect(failure).toBeInstanceOf(AiError)
    expect((failure as AiError).message).not.toContain('sk-test')
  })

  it('falha ao registrar o uso não derruba a resposta', async () => {
    const { gateway, usage } = setup()
    usage.record = async () => {
      throw new Error('banco fora')
    }
    expect((await gateway.complete({ purpose: 'padrao' }, REQUEST)).text).toBe('Oi!')
  })

  it('completeWith testa um modelo específico, fora da escolha do uso', async () => {
    const { gateway, config, anthropic } = setup()
    config.keys.anthropic = 'sk-ant'
    const model: ModelRef = { provider: 'anthropic', modelId: 'claude-y' }
    expect((await gateway.completeWith(model, { purpose: 'central_ia.teste' }, REQUEST)).model).toEqual(model)
    expect(anthropic.calls[0]?.model).toBe('claude-y')
  })
})
