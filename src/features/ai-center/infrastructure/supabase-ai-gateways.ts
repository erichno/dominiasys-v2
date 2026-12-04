import type {
  AiAvailabilityGateway,
  AiCredentialsGateway,
  CatalogSync,
  ModelTest,
} from '../application/ports'
import type { ModelRef } from '../domain/ai-center'
import { invokeFunction } from '@/shared/infrastructure/edge-functions'
import { fromQuery } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, ok, okVoid } from '@/shared/kernel/result'

const UNREACHABLE = appError(
  'ai-service-unreachable',
  'Não foi possível falar com o serviço da Central de IA. Verifique se a função "ai-settings" está publicada e se este endereço consta em ALLOWED_ORIGINS.',
)

/** Chave e catálogo passam pela Edge Function `ai-settings` (a chave nunca volta ao navegador). */
export class SupabaseAiCredentialsGateway implements AiCredentialsGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  private call<T>(body: Record<string, unknown>) {
    return invokeFunction<T>(this.client, 'ai-settings', body, UNREACHABLE)
  }

  connect(provider: string, apiKey: string) {
    return this.call<CatalogSync>({ action: 'connect', provider, apiKey })
  }

  refreshModels(provider: string) {
    return this.call<CatalogSync>({ action: 'refresh', provider })
  }

  async disconnect(provider: string) {
    const result = await this.call<unknown>({ action: 'disconnect', provider })
    return result.ok ? okVoid : result
  }

  test(ref: ModelRef) {
    return this.call<ModelTest>({ action: 'test', provider: ref.provider, modelId: ref.modelId })
  }
}

/** Qualquer pessoa ativa pergunta ao banco se a IA atende um uso (public.ai_available). */
export class SupabaseAiAvailabilityGateway implements AiAvailabilityGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async isAvailable(purpose: string) {
    const result = fromQuery(await this.client.rpc('ai_available', { p_purpose: purpose }))
    return result.ok ? ok(result.value === true) : result
  }
}
