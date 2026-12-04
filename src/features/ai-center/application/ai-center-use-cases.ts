import type {
  AiAvailabilityGateway,
  AiCenterRepository,
  AiCredentialsGateway,
  CatalogSync,
  ModelTest,
  ModelTestOptions,
} from './ports'
import { DEFAULT_PURPOSE, type AiCenter, type ModelRef } from '../domain/ai-center'
import { checkAssignable, checkDisable, parseApiKey } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface AiCenterUseCases {
  load(): Promise<Result<AiCenter>>
  /** Valida a chave no provedor, busca os modelos e guarda a chave (cifrada, no servidor). */
  connect(provider: string, rawApiKey: string): Promise<Result<CatalogSync>>
  refreshModels(provider: string): Promise<Result<CatalogSync>>
  disconnect(provider: string): Promise<Result<void>>
  /** Pergunta curta ao modelo (com `withImage`, sobre uma imagem de teste). */
  test(ref: ModelRef, options?: ModelTestOptions): Promise<Result<ModelTest>>
  setModelEnabled(center: AiCenter, ref: ModelRef, enabled: boolean): Promise<Result<void>>
  /** `null` = o uso volta ao padrão (o próprio padrão fica sem modelo, desligando a IA). */
  assign(center: AiCenter, purpose: string, ref: ModelRef | null): Promise<Result<void>>
}

/** Casos de uso da Central de IA. Validam cedo; a decisão final (RLS, gatilhos, provedor) é do servidor. */
export function createAiCenterUseCases(deps: {
  repository: AiCenterRepository
  credentials: AiCredentialsGateway
}): AiCenterUseCases {
  const { repository, credentials } = deps
  return {
    load: () => repository.load(),

    async connect(provider, rawApiKey) {
      const apiKey = parseApiKey(rawApiKey)
      return apiKey.ok ? credentials.connect(provider, apiKey.value) : apiKey
    },

    refreshModels: (provider) => credentials.refreshModels(provider),
    disconnect: (provider) => credentials.disconnect(provider),
    test: (ref, options) => credentials.test(ref, options),

    async setModelEnabled(center, ref, enabled) {
      if (!enabled) {
        const allowed = checkDisable(center, ref)
        if (!allowed.ok) return allowed
      }
      return repository.setModelEnabled(ref, enabled)
    },

    async assign(center, purpose, ref) {
      if (ref) {
        const allowed = checkAssignable(center, ref)
        if (!allowed.ok) return allowed
      }
      return repository.assign(purpose, ref)
    },
  }
}

export interface AiAvailabilityUseCases {
  /** Há modelo para o uso (o próprio ou o padrão)? Para mostrar ou esconder recursos de IA. */
  isAvailable(purpose?: string): Promise<Result<boolean>>
}

export function createAiAvailabilityUseCases(deps: {
  availability: AiAvailabilityGateway
}): AiAvailabilityUseCases {
  return { isAvailable: (purpose = DEFAULT_PURPOSE) => deps.availability.isAvailable(purpose) }
}
