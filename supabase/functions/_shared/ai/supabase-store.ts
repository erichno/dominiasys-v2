// Adaptador Supabase das portas de configuração e registro de uso. Usa a CHAVE DE SERVIÇO
// (a chave do provedor só sai do Vault por public.ai_provider_key, que o navegador não executa).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { BudgetStatus, PriceInfo } from './billing.ts'
import { AiError, isAiProviderId, type AiProviderId, type ModelRef } from './domain.ts'
import type { AiConfigStore, UsageEntry, UsageRecorder } from './ports.ts'
import type { PromptSet } from './prompts.ts'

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

  async promptFor(purpose: string): Promise<PromptSet> {
    const { data, error } = await this.admin.rpc('ai_prompt_for', { p_purpose: purpose })
    if (error) throw UNAVAILABLE
    const row = (data as { own: string | null; fallback: string | null }[] | null)?.[0]
    return { own: row?.own ?? null, fallback: row?.fallback ?? null }
  }

  async priceFor(model: ModelRef): Promise<PriceInfo | null> {
    const { data, error } = await this.admin.rpc('ai_price_for', {
      p_provider: model.provider,
      p_model: model.modelId,
    })
    if (error) throw UNAVAILABLE
    const row = (data as { input_usd_mtok: number; output_usd_mtok: number; free: boolean }[] | null)?.[0]
    return row
      ? {
          inputUsdPerMTok: Number(row.input_usd_mtok),
          outputUsdPerMTok: Number(row.output_usd_mtok),
          free: row.free,
        }
      : null
  }

  async budget(): Promise<BudgetStatus> {
    const { data, error } = await this.admin.rpc('ai_budget_status')
    if (error) throw UNAVAILABLE
    const row = (data as { limit_usd: number | null; block: boolean; spent_usd: number }[] | null)?.[0]
    return {
      limitUsd: row?.limit_usd === null || row?.limit_usd === undefined ? null : Number(row.limit_usd),
      block: row?.block ?? false,
      spentUsd: Number(row?.spent_usd ?? 0),
    }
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
      kind: entry.kind,
      provider: entry.model.provider,
      model_id: entry.model.modelId,
      ok: entry.ok,
      duration_ms: entry.durationMs,
      input_tokens: entry.usage?.input ?? null,
      output_tokens: entry.usage?.output ?? null,
      actor_id: entry.actorId,
      error: entry.error,
      cost_usd: entry.cost?.costUsd ?? null,
      price_source: entry.cost?.priceSource ?? null,
    })
    if (error) console.error('ai: falha ao registrar uso', error.message)
  }
}
