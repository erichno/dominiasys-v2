// Adaptador Supabase das portas de configuração e registro de uso. Usa a CHAVE DE SERVIÇO
// (a chave do provedor só sai do Vault por public.ai_provider_key, que o navegador não executa).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import { AiError, isAiProviderId, type AiProviderId, type ModelRef } from './domain.ts'
import type { AiConfigStore, UsageEntry, UsageRecorder } from './ports.ts'

const UNAVAILABLE = new AiError(
  'Não foi possível ler a configuração de IA. Verifique se as migrations foram aplicadas.',
  503,
)

export class SupabaseAiConfigStore implements AiConfigStore {
  private readonly admin: SupabaseClient

  constructor(admin: SupabaseClient) {
    this.admin = admin
  }

  async modelFor(purpose: string): Promise<ModelRef | null> {
    const { data, error } = await this.admin.rpc('ai_model_for', { p_purpose: purpose })
    if (error) throw UNAVAILABLE
    const row = (data as { provider: string; model_id: string }[] | null)?.[0]
    return row && isAiProviderId(row.provider) ? { provider: row.provider, modelId: row.model_id } : null
  }

  async apiKey(provider: AiProviderId): Promise<string | null> {
    const { data, error } = await this.admin.rpc('ai_provider_key', { p_provider: provider })
    if (error) throw UNAVAILABLE
    return typeof data === 'string' && data ? data : null
  }
}

export class SupabaseUsageRecorder implements UsageRecorder {
  private readonly admin: SupabaseClient

  constructor(admin: SupabaseClient) {
    this.admin = admin
  }

  async record(entry: UsageEntry): Promise<void> {
    const { error } = await this.admin.from('ai_usage_log').insert({
      purpose: entry.purpose,
      provider: entry.model.provider,
      model_id: entry.model.modelId,
      ok: entry.ok,
      duration_ms: entry.durationMs,
      input_tokens: entry.usage?.input ?? null,
      output_tokens: entry.usage?.output ?? null,
      actor_id: entry.actorId,
      error: entry.error,
    })
    if (error) console.error('ai: falha ao registrar uso', error.message)
  }
}
