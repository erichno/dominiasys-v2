import {
  fromPrice,
  PROMPT_HISTORY_COLUMNS,
  toPromptHistory,
  toUsageCall,
  toUsageReport,
  USAGE_CALL_COLUMNS,
  type PromptHistoryRow,
  type UsageCallRow,
  type UsageReportJson,
} from './rows'
import type { AiConsumptionRepository, AiPricesRepository, AiPromptsRepository } from '../application/ports'
import type { AiBudget, UsageCallFilter } from '../domain/consumption'
import type { AiPrice, PriceKey } from '../domain/pricing'
import { fromQuery, fromWrite } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { ok, okVoid } from '@/shared/kernel/result'

/** Prompts editáveis (RLS: ver = "ia" 1, mudar = "ia" 2; o histórico é gravado por gatilho). */
export class SupabaseAiPromptsRepository implements AiPromptsRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async save(purpose: string, text: string) {
    return fromWrite(
      await this.client
        .from('ai_prompts')
        .upsert({ purpose, system_text: text }, { onConflict: 'purpose' })
        .select('purpose'),
    )
  }

  async reset(purpose: string) {
    // Sem texto editado já é "usar o padrão": apagar nada não é erro.
    const removed = fromQuery(await this.client.from('ai_prompts').delete().eq('purpose', purpose))
    return removed.ok ? okVoid : removed
  }

  async history(purpose: string) {
    const result = fromQuery(
      await this.client
        .from('ai_prompt_history')
        .select(PROMPT_HISTORY_COLUMNS)
        .eq('purpose', purpose)
        .order('occurred_at', { ascending: false })
        .limit(30)
        .returns<PromptHistoryRow[]>(),
    )
    return result.ok ? ok((result.value ?? []).map(toPromptHistory)) : result
  }
}

/** Tabela de preços (RLS: ver = "ia" 1, mudar = "ia" 2; cada mudança entra na auditoria). */
export class SupabaseAiPricesRepository implements AiPricesRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async save(price: AiPrice) {
    return fromWrite(
      await this.client
        .from('ai_prices')
        .upsert(fromPrice(price), { onConflict: 'provider,model_prefix' })
        .select('provider'),
    )
  }

  async remove(key: PriceKey) {
    return fromWrite(
      await this.client
        .from('ai_prices')
        .delete()
        .eq('provider', key.provider)
        .eq('model_prefix', key.modelPrefix)
        .select('provider'),
    )
  }
}

/** Consumo, extrato e orçamento (RLS de ai_usage_log e ai_settings). */
export class SupabaseAiConsumptionRepository implements AiConsumptionRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async report() {
    const result = fromQuery(await this.client.rpc('ai_usage_report'))
    return result.ok ? ok(toUsageReport(result.value as UsageReportJson)) : result
  }

  async calls(filter: UsageCallFilter, limit: number) {
    let query = this.client
      .from('ai_usage_log')
      .select(USAGE_CALL_COLUMNS)
      .order('occurred_at', { ascending: false })
      .limit(limit)
    if (filter.purpose) query = query.eq('purpose', filter.purpose)
    if (filter.onlyErrors) query = query.eq('ok', false)
    const result = fromQuery(await query.returns<UsageCallRow[]>())
    return result.ok ? ok((result.value ?? []).map(toUsageCall)) : result
  }

  async saveBudget(budget: AiBudget) {
    return fromWrite(
      await this.client
        .from('ai_settings')
        .update({
          monthly_budget_usd: budget.monthlyUsd,
          budget_block: budget.block,
          usd_brl: budget.usdBrl,
        })
        .eq('id', true)
        .select('id'),
    )
  }
}
