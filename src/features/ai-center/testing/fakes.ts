// Adaptadores EM MEMÓRIA das portas — testam casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createAiAvailabilityUseCases, createAiCenterUseCases } from '../application/ai-center-use-cases'
import type {
  AiAvailabilityGateway,
  AiCenterRepository,
  AiCredentialsGateway,
  CatalogSync,
  ModelTest,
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
    { key: DEFAULT_PURPOSE, label: 'Padrão do sistema', hint: 'Atende todo recurso de IA' },
    { key: 'propostas.resumo', label: 'Resumo de propostas', hint: '' },
  ],
  assignments: [],
  usage: [],
  ...overrides,
})

const denied = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Servidor em memória: guarda o retrato, aplica as mudanças e registra as chamadas. */
export class InMemoryAiCenter implements AiCenterRepository, AiCredentialsGateway, AiAvailabilityGateway {
  center: AiCenter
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

  async test(ref: ModelRef): Promise<Result<ModelTest>> {
    const r = this.record(`test:${ref.modelId}`)
    return r.ok ? ok({ reply: 'OK', durationMs: 321 }) : r
  }

  async isAvailable(purpose: string) {
    const r = this.record(`available:${purpose}`)
    return r.ok ? ok(effectiveModel(this.center, purpose) !== null) : r
  }
}

export function createFakeAiCenter(center?: AiCenter) {
  const server = new InMemoryAiCenter(center)
  const services: AiCenterServices = {
    center: createAiCenterUseCases({ repository: server, credentials: server }),
    availability: createAiAvailabilityUseCases({ availability: server }),
  }
  return { services, server }
}
