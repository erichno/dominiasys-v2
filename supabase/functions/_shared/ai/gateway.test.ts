import type { BudgetStatus, PriceInfo } from './billing.ts'
import {
  AiError,
  type AiProviderId,
  type CompletionRequest,
  type ModelRef,
  type ProviderRequest,
  type TranscriptionRequest,
} from './domain.ts'
import { createAiGateway } from './gateway.ts'
import type { AiConfigStore, ProviderAdapter, ProviderAdapters, UsageEntry, UsageRecorder } from './ports.ts'
import type { PromptSet } from './prompts.ts'

const GPT: ModelRef = { provider: 'openai', modelId: 'gpt-a' }
const REQUEST: CompletionRequest = { system: 'Seja breve.', user: 'Olá' }
const AUDIO: TranscriptionRequest = { audio: new Uint8Array([1, 2, 3]), mime: 'audio/webm' }

class FakeConfig implements AiConfigStore {
  models: Record<string, ModelRef | null> = { padrao: GPT }
  keys: Partial<Record<AiProviderId, string>> = { openai: 'sk-test' }
  prompts: Record<string, PromptSet> = {}
  prices: Record<string, PriceInfo> = {
    'openai/gpt-a': { inputUsdPerMTok: 2, outputUsdPerMTok: 10, free: false },
  }
  budgetStatus: BudgetStatus = { limitUsd: null, block: false, spentUsd: 0 }
  async modelFor(purpose: string) {
    return this.models[purpose] ?? this.models.padrao ?? null
  }
  async apiKey(provider: AiProviderId) {
    return this.keys[provider] ?? null
  }
  async promptFor(purpose: string) {
    return this.prompts[purpose] ?? { own: null, fallback: 'Prompt do padrão.' }
  }
  async priceFor(model: ModelRef) {
    return this.prices[`${model.provider}/${model.modelId}`] ?? null
  }
  async budget() {
    return this.budgetStatus
  }
}

class FakeUsage implements UsageRecorder {
  readonly entries: UsageEntry[] = []
  async record(entry: UsageEntry) {
    this.entries.push(entry)
  }
}

function fakeProvider(id: AiProviderId, answer: () => Promise<{ text: string }>, transcribes = false) {
  const calls: { key: string; model: string; request: ProviderRequest }[] = []
  const heard: { key: string; preferred?: string }[] = []
  const adapter: ProviderAdapter = {
    id,
    listModels: async () => [],
    async complete(key, model, request) {
      calls.push({ key, model, request })
      const { text } = await answer()
      return { text, usage: { input: 1_000_000, output: 100_000 } }
    },
    ...(transcribes
      ? {
          async transcribe(key: string, _request: TranscriptionRequest, preferred?: string) {
            heard.push({ key, preferred })
            return { text: 'olá mundo', model: `${id}-whisper` }
          },
        }
      : {}),
  }
  return { adapter, calls, heard }
}

function setup(answer: () => Promise<{ text: string }> = async () => ({ text: 'Oi!' })) {
  const config = new FakeConfig()
  const usage = new FakeUsage()
  const openai = fakeProvider('openai', answer, true)
  const anthropic = fakeProvider('anthropic', answer)
  const groq = fakeProvider('groq', answer, true)
  const gemini = fakeProvider('gemini', answer)
  const providers = {
    gemini: gemini.adapter,
    openai: openai.adapter,
    anthropic: anthropic.adapter,
    groq: groq.adapter,
  } as unknown as ProviderAdapters
  let clock = 1000
  const gateway = createAiGateway({ config, usage, providers, now: () => (clock += 25) })
  return { gateway, config, usage, openai, anthropic, groq }
}

describe('gateway de IA — texto', () => {
  it('usa o modelo do uso, com a chave do provedor, e registra a chamada com custo', async () => {
    const { gateway, openai, usage } = setup()
    const result = await gateway.complete({ purpose: 'propostas.resumo', actorId: 'u1' }, REQUEST)
    expect(result).toEqual({ text: 'Oi!', model: GPT, usage: { input: 1_000_000, output: 100_000 } })
    expect(openai.calls[0]).toMatchObject({ key: 'sk-test', model: 'gpt-a', request: { maxTokens: 2048 } })
    expect(usage.entries).toEqual([
      expect.objectContaining({
        purpose: 'propostas.resumo',
        kind: 'texto',
        ok: true,
        actorId: 'u1',
        durationMs: 25,
        error: null,
        // 1M de entrada a US$ 2 + 100 mil de saída a US$ 10/M
        cost: { costUsd: 3, priceSource: 'tabela' },
      }),
    ])
  })

  it('prompt do uso (editável na Central) vence o do código; sem nenhum, vale o do padrão', async () => {
    const { gateway, config, openai } = setup()
    config.prompts['propostas.resumo'] = { own: 'Prompt editado.', fallback: 'Prompt do padrão.' }
    await gateway.complete({ purpose: 'propostas.resumo' }, REQUEST)
    await gateway.complete({ purpose: 'outro.uso' }, REQUEST)
    await gateway.complete({ purpose: 'outro.uso' }, { user: 'Olá' })
    expect(openai.calls.map((c) => c.request.system)).toEqual([
      'Prompt editado.',
      'Seja breve.',
      'Prompt do padrão.',
    ])
  })

  it('cada uso pode ter o seu modelo (trocar não muda quem chama)', async () => {
    const { gateway, config, anthropic, usage } = setup()
    config.models['contratos.revisao'] = { provider: 'anthropic', modelId: 'claude-x' }
    config.keys.anthropic = 'sk-ant'
    const result = await gateway.complete({ purpose: 'contratos.revisao' }, REQUEST)
    expect(result.model).toEqual({ provider: 'anthropic', modelId: 'claude-x' })
    expect(anthropic.calls[0]?.key).toBe('sk-ant')
    expect(usage.entries[0]?.cost).toEqual({ costUsd: null, priceSource: 'desconhecido' })
  })

  it('orçamento atingido com bloqueio: recusa sem chamar o provedor; sem bloqueio, segue', async () => {
    const { gateway, config, openai } = setup()
    config.budgetStatus = { limitUsd: 10, block: true, spentUsd: 10 }
    await expect(gateway.complete({ purpose: 'padrao' }, REQUEST)).rejects.toMatchObject({
      status: 429,
      message: expect.stringMatching(/US\$ 10,00/),
    })
    expect(openai.calls).toEqual([])
    config.budgetStatus = { limitUsd: 10, block: false, spentUsd: 50 }
    await expect(gateway.complete({ purpose: 'padrao' }, REQUEST)).resolves.toMatchObject({ text: 'Oi!' })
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

  it('falha do provedor é registrada sem custo e repassada; erro desconhecido vira mensagem genérica', async () => {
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
      cost: null,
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

  it('completeWith testa um modelo específico, sem o freio do orçamento', async () => {
    const { gateway, config, anthropic } = setup()
    config.keys.anthropic = 'sk-ant'
    config.budgetStatus = { limitUsd: 1, block: true, spentUsd: 5 }
    const model: ModelRef = { provider: 'anthropic', modelId: 'claude-y' }
    expect((await gateway.completeWith(model, { purpose: 'central_ia.teste' }, REQUEST)).model).toEqual(model)
    expect(anthropic.calls[0]?.model).toBe('claude-y')
  })
})

describe('gateway de IA — imagens', () => {
  const IMAGE = { mime: 'image/png' as const, data: 'QUJD' }

  it('leva as imagens até o provedor', async () => {
    const { gateway, openai } = setup()
    await gateway.complete({ purpose: 'padrao' }, { user: 'Leia a Imagem 1.', images: [IMAGE] })
    expect(openai.calls[0]?.request.images).toEqual([IMAGE])
  })

  it('imagem inválida é recusada antes do provedor e sem registro de uso', async () => {
    const { gateway, openai, usage } = setup()
    await expect(
      gateway.complete({ purpose: 'padrao' }, { user: 'Leia.', images: [{ ...IMAGE, data: '%%%' }] }),
    ).rejects.toMatchObject({ status: 400, message: expect.stringMatching(/não chegou inteira/) })
    expect(openai.calls).toHaveLength(0)
    expect(usage.entries).toHaveLength(0)
  })

  it('provedor recusou um pedido com imagem: sugere escolher um modelo que lê imagens', async () => {
    const { gateway, usage } = setup(async () => {
      throw new AiError('O provedor recusou o pedido: image input not supported', 400)
    })
    await expect(gateway.complete({ purpose: 'padrao' }, { user: 'Leia.', images: [IMAGE] })).rejects.toThrow(
      /Se o modelo não lê imagens, escolha outro na Central de IA\./,
    )
    expect(usage.entries[0]).toMatchObject({ ok: false })
    // Sem imagem, a mensagem do provedor segue como veio.
    await expect(gateway.complete({ purpose: 'padrao' }, REQUEST)).rejects.toThrow(
      'O provedor recusou o pedido: image input not supported',
    )
  })
})

describe('gateway de IA — transcrição', () => {
  it('usa o provedor do modelo do uso, se ele transcreve, e registra sem estimativa de custo', async () => {
    const { gateway, openai, usage } = setup()
    const result = await gateway.transcribe({ purpose: 'reunioes.ata', actorId: 'u1' }, AUDIO)
    expect(result).toEqual({ text: 'olá mundo', model: { provider: 'openai', modelId: 'openai-whisper' } })
    expect(openai.heard).toEqual([{ key: 'sk-test', preferred: 'gpt-a' }])
    expect(usage.entries[0]).toMatchObject({
      kind: 'transcricao',
      ok: true,
      model: { provider: 'openai', modelId: 'openai-whisper' },
      cost: { costUsd: null, priceSource: 'sem_estimativa' },
    })
  })

  it('provedor do uso que não transcreve: cai no primeiro com chave, na ordem OpenAI → Groq → Gemini', async () => {
    const { gateway, config, groq } = setup()
    config.models.padrao = { provider: 'anthropic', modelId: 'claude-x' }
    config.keys = { anthropic: 'sk-ant', groq: 'gk' }
    expect((await gateway.transcribe({ purpose: 'padrao' }, AUDIO)).model.provider).toBe('groq')
    expect(groq.heard).toEqual([{ key: 'gk', preferred: undefined }])
  })

  it('sem quem transcreva, áudio vazio, grande demais ou de outro tipo: erro claro', async () => {
    const { gateway, config } = setup()
    await expect(
      gateway.transcribe({ purpose: 'padrao' }, { ...AUDIO, audio: new Uint8Array() }),
    ).rejects.toThrow(/vazio/)
    await expect(
      gateway.transcribe({ purpose: 'padrao' }, { ...AUDIO, audio: new Uint8Array(25 * 1024 * 1024 + 1) }),
    ).rejects.toMatchObject({ status: 413 })
    await expect(gateway.transcribe({ purpose: 'padrao' }, { ...AUDIO, mime: 'image/png' })).rejects.toThrow(
      /Formato/,
    )
    config.keys = { anthropic: 'sk-ant' }
    await expect(gateway.transcribe({ purpose: 'padrao' }, AUDIO)).rejects.toThrow(/OpenAI, Groq ou Gemini/)
  })

  it('orçamento atingido com bloqueio também barra a transcrição', async () => {
    const { gateway, config, openai } = setup()
    config.budgetStatus = { limitUsd: 5, block: true, spentUsd: 6 }
    await expect(gateway.transcribe({ purpose: 'padrao' }, AUDIO)).rejects.toMatchObject({ status: 429 })
    expect(openai.heard).toEqual([])
  })
})
