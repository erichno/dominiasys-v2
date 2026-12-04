// Linhas do banco → domínio. Nomes de coluna ficam só aqui.
import type { AiAssignment, AiModel, AiProvider, AiPurpose, PurposeUsage } from '../domain/ai-center'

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
export const PURPOSE_COLUMNS = 'key, label, hint'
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

export const toPurpose = (row: PurposeRow): AiPurpose => ({ key: row.key, label: row.label, hint: row.hint })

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
