import type { AiCenter, ModelRef } from '../domain/ai-center'
import type { AiBudget, UsageCall, UsageCallFilter, UsageReport } from '../domain/consumption'
import type { AiPrice, PriceKey } from '../domain/pricing'
import type { PromptHistoryEntry } from '../domain/prompts'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída: o retrato da Central de IA e o que se muda sem tocar em chave (banco, com RLS). */
export interface AiCenterRepository {
  load(): Promise<Result<AiCenter>>
  setModelEnabled(ref: ModelRef, enabled: boolean): Promise<Result<void>>
  /** `null` = o uso volta ao modelo padrão. */
  assign(purpose: string, ref: ModelRef | null): Promise<Result<void>>
}

/** Resultado de buscar o catálogo de um provedor. */
export interface CatalogSync {
  readonly models: number
  /** Usos cujo modelo sumiu do provedor (voltaram ao padrão). */
  readonly droppedPurposes: readonly string[]
}

/** `withImage`: manda uma imagem de teste, para confirmar que o modelo lê imagens. */
export interface ModelTestOptions {
  readonly withImage?: boolean
}

export interface ModelTest {
  readonly reply: string
  readonly durationMs: number
}

/** Porta de saída: tudo que envolve a chave do provedor (Edge Function `ai-settings`). */
export interface AiCredentialsGateway {
  connect(provider: string, apiKey: string): Promise<Result<CatalogSync>>
  refreshModels(provider: string): Promise<Result<CatalogSync>>
  disconnect(provider: string): Promise<Result<void>>
  test(ref: ModelRef, options?: ModelTestOptions): Promise<Result<ModelTest>>
}

/** Porta de saída: qualquer pessoa do painel pergunta se a IA atende um uso (sem ver detalhes). */
export interface AiAvailabilityGateway {
  isAvailable(purpose: string): Promise<Result<boolean>>
}

/** Porta de saída: prompts editáveis de cada uso (banco, com RLS; o histórico é gravado por gatilho). */
export interface AiPromptsRepository {
  save(purpose: string, text: string): Promise<Result<void>>
  /** Apaga o texto editado: o uso volta ao prompt padrão. */
  reset(purpose: string): Promise<Result<void>>
  history(purpose: string): Promise<Result<PromptHistoryEntry[]>>
}

/** Porta de saída: tabela de preços (banco, com RLS). */
export interface AiPricesRepository {
  /** Cria ou atualiza pelo par provedor + prefixo. */
  save(price: AiPrice): Promise<Result<void>>
  remove(key: PriceKey): Promise<Result<void>>
}

/** Porta de saída: consumo, extrato e orçamento (banco, com RLS). */
export interface AiConsumptionRepository {
  report(): Promise<Result<UsageReport>>
  calls(filter: UsageCallFilter, limit: number): Promise<Result<UsageCall[]>>
  saveBudget(budget: AiBudget): Promise<Result<void>>
}

export interface Transcript {
  readonly text: string
  readonly provider: string
  readonly modelId: string
}

/** Porta de saída: fala → texto, para toda a aplicação (Edge Function `ai-transcribe`). */
export interface AiTranscriptionGateway {
  transcribe(purpose: string, audio: Blob, language: string): Promise<Result<Transcript>>
}
