// Adaptadores EM MEMÓRIA das portas — testam casos de uso e telas sem Supabase, sem rede e sem Docker.
import {
  createAiConsumptionUseCases,
  createAiPriceUseCases,
  createAiPromptUseCases,
  createAiTranscriptionUseCases,
} from '../application/ai-console-use-cases'
import { createAiAvailabilityUseCases, createAiCenterUseCases } from '../application/ai-center-use-cases'
import type {
  AiAvailabilityGateway,
  AiCenterRepository,
  AiConsumptionRepository,
  AiCredentialsGateway,
  AiPricesRepository,
  AiPromptsRepository,
  AiTranscriptionGateway,
  CatalogSync,
  ModelTest,
  ModelTestOptions,
  Transcript,
} from '../application/ports'
import type { AiCenterServices } from '../application/services'
import {
  DEFAULT_PURPOSE,
  effectiveModel,
  sameModel,
  type AiCenter,
  type AiModel,
  type AiProvider,
  type ModelRef,
} from '../domain/ai-center'
import type { AiBudget, UsageCall, UsageReport, UsageTotals } from '../domain/consumption'
import { samePrice, type AiPrice, type PriceKey } from '../domain/pricing'
import type { PromptHistoryEntry } from '../domain/prompts'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const provider = (overrides: Partial<AiProvider> = {}): AiProvider => ({
  id: 'openai',
  label: 'OpenAI',
  connected: false,
  secretHint: null,
  connectedAt: null,
  modelsFetchedAt: null,
  ...overrides,
})

export const model = (overrides: Partial<AiModel> = {}): AiModel => ({
  provider: 'openai',
  modelId: 'gpt-a',
  label: 'gpt-a',
  enabled: true,
  ...overrides,
})

/** Central com OpenAI conectada (2 modelos), Anthropic sem chave e dois usos. */
export const sampleCenter = (overrides: Partial<AiCenter> = {}): AiCenter => ({
  providers: [
    provider({
      connected: true,
      secretHint: 'abcd',
      connectedAt: '2026-12-01T10:00:00Z',
      modelsFetchedAt: '2026-12-01T10:00:00Z',
    }),
    provider({ id: 'anthropic', label: 'Anthropic' }),
  ],
  models: [model(), model({ modelId: 'gpt-b', label: 'gpt-b' })],
  purposes: [
    {
      key: DEFAULT_PURPOSE,
      label: 'Padrão do sistema',
      hint: 'Atende todo recurso de IA',
      defaultPrompt: 'Você é o assistente da Domínia.',
    },
    { key: 'propostas.resumo', label: 'Resumo de propostas', hint: '', defaultPrompt: null },
  ],
  assignments: [],
  usage: [],
  prompts: [],
  prices: [samplePrice()],
  ...overrides,
})

export const samplePrice = (overrides: Partial<AiPrice> = {}): AiPrice => ({
  provider: 'openai',
  modelPrefix: 'gpt-a',
  inputUsdPerMTok: 2,
  outputUsdPerMTok: 10,
  free: false,
  note: '',
  sourceUrl: 'https://example.com/precos',
  checkedOn: '2026-11-05',
  ...overrides,
})

const totals = (overrides: Partial<UsageTotals> = {}): UsageTotals => ({
  calls: 0,
  errors: 0,
  inputTokens: 0,
  outputTokens: 0,
  costUsd: 0,
  unpriced: 0,
  ...overrides,
})

/** Mês com 12 chamadas, US$ 8,40 gastos e orçamento de US$ 10 (84%: atenção). */
export const sampleReport = (overrides: Partial<UsageReport> = {}): UsageReport => ({
  totals: {
    today: totals({ calls: 2, costUsd: 1.2 }),
    week: totals({ calls: 5, costUsd: 3 }),
    month: totals({
      calls: 12,
      errors: 1,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 8.4,
      unpriced: 1,
    }),
    prevMonth: totals({ calls: 20, costUsd: 15 }),
    last30: totals({ calls: 14, costUsd: 9 }),
  },
  daily: [],
  byPurpose: [
    {
      purpose: 'propostas.resumo',
      calls: 12,
      errors: 1,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 8.4,
    },
  ],
  byModel: [
    {
      provider: 'openai',
      modelId: 'gpt-a',
      calls: 11,
      inputTokens: 120_000,
      outputTokens: 30_000,
      costUsd: 8.4,
      unpriced: false,
    },
  ],
  monthProjectionUsd: 25.2,
  budget: { monthlyUsd: 10, block: false, usdBrl: 5 },
  ...overrides,
})

export const sampleCall = (overrides: Partial<UsageCall> = {}): UsageCall => ({
  id: 1,
  occurredAt: '2026-12-03T14:00:00Z',
  purpose: 'propostas.resumo',
  kind: 'texto',
  provider: 'openai',
  modelId: 'gpt-a',
  ok: true,
  durationMs: 1200,
  inputTokens: 1000,
  outputTokens: 200,
  costUsd: 0.004,
  priceSource: 'tabela',
  error: null,
  ...overrides,
})

const denied = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Servidor em memória: guarda o retrato, aplica as mudanças e registra as chamadas. */
export class InMemoryAiCenter implements AiCenterRepository, AiCredentialsGateway, AiAvailabilityGateway {
  center: AiCenter
  report: UsageReport = sampleReport()
  usageCalls: UsageCall[] = [
    sampleCall(),
    sampleCall({ id: 2, ok: false, error: 'O provedor limitou o uso.' }),
  ]
  promptHistory: PromptHistoryEntry[] = []
  transcript = 'olá, isto é um teste'
  readonly calls: string[] = []
  fail = false
  /** Modelos que o "provedor" libera ao conectar/atualizar. */
  catalog: Record<string, string[]> = { openai: ['gpt-a', 'gpt-b'], anthropic: ['claude-a'] }

  constructor(center: AiCenter = sampleCenter()) {
    this.center = center
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? denied() : okVoid
  }

  private patch(change: Partial<AiCenter>) {
    this.center = { ...this.center, ...change }
  }

  async load() {
    const r = this.record('load')
    return r.ok ? ok(this.center) : r
  }

  async setModelEnabled(ref: ModelRef, enabled: boolean) {
    const r = this.record(`enable:${ref.modelId}:${enabled}`)
    if (r.ok)
      this.patch({ models: this.center.models.map((m) => (sameModel(m, ref) ? { ...m, enabled } : m)) })
    return r
  }

  async assign(purpose: string, ref: ModelRef | null) {
    const r = this.record(`assign:${purpose}:${ref ? ref.modelId : 'padrao'}`)
    if (!r.ok) return r
    const others = this.center.assignments.filter((a) => a.purpose !== purpose)
    this.patch({ assignments: ref ? [...others, { purpose, model: ref }] : others })
    return r
  }

  private sync(providerId: string, apiKey: string | null): Result<CatalogSync> {
    const ids = this.catalog[providerId] ?? []
    const dropped = this.center.assignments
      .filter((a) => a.model.provider === providerId && !ids.includes(a.model.modelId))
      .map((a) => a.purpose)
    this.patch({
      providers: this.center.providers.map((p) =>
        p.id === providerId
          ? { ...p, connected: true, secretHint: apiKey ? apiKey.slice(-4) : p.secretHint }
          : p,
      ),
      models: [
        ...this.center.models.filter((m) => m.provider !== providerId),
        ...ids.map((id) => model({ provider: providerId, modelId: id, label: id })),
      ],
      assignments: this.center.assignments.filter((a) => !dropped.includes(a.purpose)),
    })
    return ok({ models: ids.length, droppedPurposes: dropped })
  }

  async connect(providerId: string, apiKey: string) {
    const r = this.record(`connect:${providerId}:${apiKey}`)
    return r.ok ? this.sync(providerId, apiKey) : r
  }

  async refreshModels(providerId: string) {
    const r = this.record(`refresh:${providerId}`)
    return r.ok ? this.sync(providerId, null) : r
  }

  async disconnect(providerId: string) {
    const r = this.record(`disconnect:${providerId}`)
    if (!r.ok) return r
    this.patch({
      providers: this.center.providers.map((p) =>
        p.id === providerId ? { ...p, connected: false, secretHint: null } : p,
      ),
      models: this.center.models.filter((m) => m.provider !== providerId),
      assignments: this.center.assignments.filter((a) => a.model.provider !== providerId),
    })
    return r
  }

  async test(ref: ModelRef, options: ModelTestOptions = {}): Promise<Result<ModelTest>> {
    const r = this.record(`test${options.withImage ? '-image' : ''}:${ref.modelId}`)
    return r.ok ? ok({ reply: options.withImage ? 'Vermelho' : 'OK', durationMs: 321 }) : r
  }

  async isAvailable(purpose: string) {
    const r = this.record(`available:${purpose}`)
    return r.ok ? ok(effectiveModel(this.center, purpose) !== null) : r
  }

  // Prompts, preços, consumo e transcrição: adaptadores à parte (cada porta tem o seu "save").

  readonly prompts: AiPromptsRepository = {
    save: async (purpose, text) => {
      const r = this.record(`prompt:${purpose}`)
      if (!r.ok) return r
      const others = this.center.prompts.filter((p) => p.purpose !== purpose)
      this.patch({ prompts: [...others, { purpose, text, updatedAt: '2026-12-04T12:00:00Z' }] })
      this.promptHistory = [
        { id: this.promptHistory.length + 1, occurredAt: '2026-12-04T12:00:00Z', kind: 'texto', text },
        ...this.promptHistory,
      ]
      return r
    },
    reset: async (purpose) => {
      const r = this.record(`prompt-reset:${purpose}`)
      if (!r.ok) return r
      this.patch({ prompts: this.center.prompts.filter((p) => p.purpose !== purpose) })
      this.promptHistory = [
        { id: this.promptHistory.length + 1, occurredAt: '2026-12-04T12:00:00Z', kind: 'padrao', text: null },
        ...this.promptHistory,
      ]
      return r
    },
    history: async (purpose) => {
      const r = this.record(`prompt-history:${purpose}`)
      return r.ok ? ok(this.promptHistory) : r
    },
  }

  readonly prices: AiPricesRepository = {
    save: async (price: AiPrice) => {
      const r = this.record(`price:${price.provider}/${price.modelPrefix}`)
      if (r.ok) this.patch({ prices: [...this.center.prices.filter((p) => !samePrice(p, price)), price] })
      return r
    },
    remove: async (key: PriceKey) => {
      const r = this.record(`price-delete:${key.provider}/${key.modelPrefix}`)
      if (r.ok) this.patch({ prices: this.center.prices.filter((p) => !samePrice(p, key)) })
      return r
    },
  }

  readonly consumption: AiConsumptionRepository = {
    report: async () => {
      const r = this.record('report')
      return r.ok ? ok(this.report) : r
    },
    calls: async (filter) => {
      const r = this.record(`calls:${filter.purpose || '*'}:${filter.onlyErrors ? 'erros' : 'todas'}`)
      if (!r.ok) return r
      return ok(
        this.usageCalls.filter(
          (c) => (!filter.purpose || c.purpose === filter.purpose) && (!filter.onlyErrors || !c.ok),
        ),
      )
    },
    saveBudget: async (budget: AiBudget) => {
      const r = this.record(`budget:${budget.monthlyUsd ?? 'sem'}:${budget.block}:${budget.usdBrl}`)
      if (r.ok) this.report = { ...this.report, budget }
      return r
    },
  }

  readonly transcription: AiTranscriptionGateway = {
    transcribe: async (purpose, audio) => {
      const r = this.record(`transcribe:${purpose}:${audio.size}`)
      return r.ok ? ok<Transcript>({ text: this.transcript, provider: 'openai', modelId: 'whisper' }) : r
    },
  }
}

export function createFakeAiCenter(center?: AiCenter) {
  const server = new InMemoryAiCenter(center)
  const services: AiCenterServices = {
    center: createAiCenterUseCases({ repository: server, credentials: server }),
    prompts: createAiPromptUseCases({ prompts: server.prompts }),
    prices: createAiPriceUseCases({ prices: server.prices }),
    consumption: createAiConsumptionUseCases({ consumption: server.consumption }),
    availability: createAiAvailabilityUseCases({ availability: server }),
    transcription: createAiTranscriptionUseCases({ transcription: server.transcription }),
  }
  return { services, server }
}
