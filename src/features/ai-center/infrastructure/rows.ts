// Linhas do banco → domínio. Nomes de coluna ficam só aqui.
import type { AiAssignment, AiModel, AiProvider, AiPurpose, PurposeUsage } from '../domain/ai-center'
import type {
  AiBudget,
  UsageByModel,
  UsageByPurpose,
  UsageCall,
  UsagePeriod,
  UsageReport,
  UsageTotals,
} from '../domain/consumption'
import type { AiPrice } from '../domain/pricing'
import type { AiPromptOverride, PromptHistoryEntry } from '../domain/prompts'

export interface ProviderRow {
  id: string
  label: string
  connected_at: string | null
  secret_hint: string | null
  models_fetched_at: string | null
}

export interface ModelRow {
  provider: string
  model_id: string
  label: string
  enabled: boolean
}

export interface PurposeRow {
  key: string
  label: string
  hint: string
  default_prompt: string | null
}

export interface AssignmentRow {
  purpose: string
  provider: string
  model_id: string
}

export interface UsageRow {
  purpose: string
  calls: number | string
  errors: number | string
  input_tokens: number | string
  output_tokens: number | string
}

export const PROVIDER_COLUMNS = 'id, label, connected_at, secret_hint, models_fetched_at'
export const MODEL_COLUMNS = 'provider, model_id, label, enabled'
export const PURPOSE_COLUMNS = 'key, label, hint, default_prompt'
export const ASSIGNMENT_COLUMNS = 'purpose, provider, model_id'

export const toProvider = (row: ProviderRow): AiProvider => ({
  id: row.id,
  label: row.label,
  connected: row.connected_at !== null,
  secretHint: row.secret_hint,
  connectedAt: row.connected_at,
  modelsFetchedAt: row.models_fetched_at,
})

export const toModel = (row: ModelRow): AiModel => ({
  provider: row.provider,
  modelId: row.model_id,
  label: row.label,
  enabled: row.enabled,
})

export const toPurpose = (row: PurposeRow): AiPurpose => ({
  key: row.key,
  label: row.label,
  hint: row.hint,
  defaultPrompt: row.default_prompt,
})

export const toAssignment = (row: AssignmentRow): AiAssignment => ({
  purpose: row.purpose,
  model: { provider: row.provider, modelId: row.model_id },
})

// bigint chega como texto pelo PostgREST.
export const toUsage = (row: UsageRow): PurposeUsage => ({
  purpose: row.purpose,
  calls: Number(row.calls),
  errors: Number(row.errors),
  inputTokens: Number(row.input_tokens),
  outputTokens: Number(row.output_tokens),
})

// Prompts -----------------------------------------------------------------------------------------

export interface PromptRow {
  purpose: string
  system_text: string
  updated_at: string
}
export const PROMPT_COLUMNS = 'purpose, system_text, updated_at'
export const toPromptOverride = (row: PromptRow): AiPromptOverride => ({
  purpose: row.purpose,
  text: row.system_text,
  updatedAt: row.updated_at,
})

export interface PromptHistoryRow {
  id: number
  occurred_at: string
  kind: 'texto' | 'padrao'
  system_text: string | null
}
export const PROMPT_HISTORY_COLUMNS = 'id, occurred_at, kind, system_text'
export const toPromptHistory = (row: PromptHistoryRow): PromptHistoryEntry => ({
  id: row.id,
  occurredAt: row.occurred_at,
  kind: row.kind,
  text: row.system_text,
})

// Preços ------------------------------------------------------------------------------------------

export interface PriceRow {
  provider: string
  model_prefix: string
  input_usd_mtok: number | string
  output_usd_mtok: number | string
  free: boolean
  note: string
  source_url: string | null
  checked_on: string
}
export const PRICE_COLUMNS =
  'provider, model_prefix, input_usd_mtok, output_usd_mtok, free, note, source_url, checked_on'
export const toPrice = (row: PriceRow): AiPrice => ({
  provider: row.provider,
  modelPrefix: row.model_prefix,
  inputUsdPerMTok: Number(row.input_usd_mtok),
  outputUsdPerMTok: Number(row.output_usd_mtok),
  free: row.free,
  note: row.note,
  sourceUrl: row.source_url,
  checkedOn: row.checked_on,
})
export const fromPrice = (price: AiPrice): PriceRow => ({
  provider: price.provider,
  model_prefix: price.modelPrefix,
  input_usd_mtok: price.inputUsdPerMTok,
  output_usd_mtok: price.outputUsdPerMTok,
  free: price.free,
  note: price.note,
  source_url: price.sourceUrl,
  checked_on: price.checkedOn,
})

// Consumo -----------------------------------------------------------------------------------------

type Num = number | string | null

interface TotalsJson {
  calls: Num
  errors: Num
  input_tokens: Num
  output_tokens: Num
  cost_usd: Num
  unpriced: Num
}

/** O jsonb de public.ai_usage_report. */
export interface UsageReportJson {
  totals: Partial<Record<'today' | 'week' | 'month' | 'prev_month' | 'last30', TotalsJson>> | null
  daily: { day: string; calls: Num; cost_usd: Num }[]
  by_purpose: (Omit<TotalsJson, 'unpriced'> & { purpose: string })[]
  by_model: (Omit<TotalsJson, 'unpriced' | 'errors'> & {
    provider: string
    model_id: string
    unpriced: boolean
  })[]
  month_projection_usd: Num
  settings: { monthly_budget_usd: Num; budget_block: boolean; usd_brl: Num } | null
}

const num = (value: Num | undefined) => Number(value ?? 0)

const toTotals = (row: TotalsJson | undefined): UsageTotals => ({
  calls: num(row?.calls),
  errors: num(row?.errors),
  inputTokens: num(row?.input_tokens),
  outputTokens: num(row?.output_tokens),
  costUsd: num(row?.cost_usd),
  unpriced: num(row?.unpriced),
})

const PERIODS: Record<UsagePeriod, keyof NonNullable<UsageReportJson['totals']>> = {
  today: 'today',
  week: 'week',
  month: 'month',
  prevMonth: 'prev_month',
  last30: 'last30',
}

export function toUsageReport(json: UsageReportJson): UsageReport {
  const totals = Object.fromEntries(
    Object.entries(PERIODS).map(([period, key]) => [period, toTotals(json.totals?.[key])]),
  ) as Record<UsagePeriod, UsageTotals>
  const budget: AiBudget = {
    monthlyUsd: json.settings?.monthly_budget_usd == null ? null : Number(json.settings.monthly_budget_usd),
    block: json.settings?.budget_block ?? false,
    usdBrl: num(json.settings?.usd_brl ?? 5.5),
  }
  return {
    totals,
    daily: json.daily.map((d) => ({ day: d.day, calls: num(d.calls), costUsd: num(d.cost_usd) })),
    byPurpose: json.by_purpose.map((p): UsageByPurpose => ({
      purpose: p.purpose,
      ...toTotals({ ...p, unpriced: 0 }),
    })),
    byModel: json.by_model.map((m): UsageByModel => ({
      provider: m.provider,
      modelId: m.model_id,
      calls: num(m.calls),
      inputTokens: num(m.input_tokens),
      outputTokens: num(m.output_tokens),
      costUsd: num(m.cost_usd),
      unpriced: m.unpriced,
    })),
    monthProjectionUsd: num(json.month_projection_usd),
    budget,
  }
}

export interface UsageCallRow {
  id: number
  occurred_at: string
  purpose: string
  kind: 'texto' | 'transcricao'
  provider: string
  model_id: string
  ok: boolean
  duration_ms: number
  input_tokens: number | null
  output_tokens: number | null
  cost_usd: number | string | null
  price_source: UsageCall['priceSource']
  error: string | null
}
export const USAGE_CALL_COLUMNS =
  'id, occurred_at, purpose, kind, provider, model_id, ok, duration_ms, input_tokens, output_tokens, cost_usd, price_source, error'
export const toUsageCall = (row: UsageCallRow): UsageCall => ({
  id: row.id,
  occurredAt: row.occurred_at,
  purpose: row.purpose,
  kind: row.kind,
  provider: row.provider,
  modelId: row.model_id,
  ok: row.ok,
  durationMs: row.duration_ms,
  inputTokens: row.input_tokens,
  outputTokens: row.output_tokens,
  costUsd: row.cost_usd === null ? null : Number(row.cost_usd),
  priceSource: row.price_source,
  error: row.error,
})
