import {
  ASSIGNMENT_COLUMNS,
  MODEL_COLUMNS,
  PRICE_COLUMNS,
  PROMPT_COLUMNS,
  PROVIDER_COLUMNS,
  PURPOSE_COLUMNS,
  toAssignment,
  toModel,
  toPrice,
  toPromptOverride,
  toProvider,
  toPurpose,
  toUsage,
  type AssignmentRow,
  type ModelRow,
  type PriceRow,
  type PromptRow,
  type ProviderRow,
  type PurposeRow,
  type UsageRow,
} from './rows'
import type { AiCenterRepository } from '../application/ports'
import type { AiCenter, ModelRef } from '../domain/ai-center'
import { fromQuery, fromWrite, readAll } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { ok, okVoid, type Result } from '@/shared/kernel/result'

/** Leitura e ajustes sem segredo da Central de IA, direto no banco (RLS: só quem tem "ia"). */
export class SupabaseAiCenterRepository implements AiCenterRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async load(): Promise<Result<AiCenter>> {
    const db = this.client
    const [providers, models, purposes, assignments, usage, prompts, prices] = await Promise.all([
      db.from('ai_providers').select(PROVIDER_COLUMNS).order('position').returns<ProviderRow[]>(),
      readAll<ModelRow>((from, to) =>
        db.from('ai_models').select(MODEL_COLUMNS).order('provider').order('model_id').range(from, to),
      ),
      db.from('ai_purposes').select(PURPOSE_COLUMNS).order('position').order('key').returns<PurposeRow[]>(),
      db.from('ai_model_assignments').select(ASSIGNMENT_COLUMNS).returns<AssignmentRow[]>(),
      db.rpc('ai_usage_summary'),
      db.from('ai_prompts').select(PROMPT_COLUMNS).returns<PromptRow[]>(),
      db
        .from('ai_prices')
        .select(PRICE_COLUMNS)
        .order('provider')
        .order('model_prefix')
        .returns<PriceRow[]>(),
    ])
    const p = fromQuery(providers)
    if (!p.ok) return p
    if (!models.ok) return models
    const pu = fromQuery(purposes)
    if (!pu.ok) return pu
    const a = fromQuery(assignments)
    if (!a.ok) return a
    const u = fromQuery(usage)
    if (!u.ok) return u
    const pr = fromQuery(prompts)
    if (!pr.ok) return pr
    const pc = fromQuery(prices)
    if (!pc.ok) return pc
    return ok({
      providers: (p.value ?? []).map(toProvider),
      models: models.value.map(toModel),
      purposes: (pu.value ?? []).map(toPurpose),
      assignments: (a.value ?? []).map(toAssignment),
      usage: ((u.value ?? []) as UsageRow[]).map(toUsage),
      prompts: (pr.value ?? []).map(toPromptOverride),
      prices: (pc.value ?? []).map(toPrice),
    })
  }

  async setModelEnabled(ref: ModelRef, enabled: boolean) {
    return fromWrite(
      await this.client
        .from('ai_models')
        .update({ enabled })
        .eq('provider', ref.provider)
        .eq('model_id', ref.modelId)
        .select('model_id'),
    )
  }

  async assign(purpose: string, ref: ModelRef | null) {
    if (!ref) {
      // Sem escolha própria já é "usar o padrão": apagar nada não é erro.
      const removed = fromQuery(
        await this.client.from('ai_model_assignments').delete().eq('purpose', purpose),
      )
      return removed.ok ? okVoid : removed
    }
    return fromWrite(
      await this.client
        .from('ai_model_assignments')
        .upsert({ purpose, provider: ref.provider, model_id: ref.modelId }, { onConflict: 'purpose' })
        .select('purpose'),
    )
  }
}
