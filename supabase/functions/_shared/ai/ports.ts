// Portas do gateway de IA. O caso de uso (gateway.ts) só conhece estas interfaces; os adaptadores
// concretos são os provedores HTTP (./providers) e o banco (./supabase-store.ts).
import type { BudgetStatus, CostEstimate, PriceInfo } from './billing.ts'
import type {
  AiProviderId,
  ModelInfo,
  ModelRef,
  ProviderRequest,
  TokenUsage,
  TranscriptionRequest,
} from './domain.ts'
import type { PromptSet } from './prompts.ts'

/** Resposta de um provedor, já em texto. */
export interface ProviderCompletion {
  readonly text: string
  readonly usage: TokenUsage | null
}

/** Um provedor de IA (Anthropic, OpenAI…) atrás da mesma interface. */
export interface ProviderAdapter {
  readonly id: AiProviderId
  /** Modelos de TEXTO que a chave libera. Chave recusada = AiError. */
  listModels(apiKey: string): Promise<ModelInfo[]>
  complete(apiKey: string, model: string, request: ProviderRequest): Promise<ProviderCompletion>
  /**
   * Fala → texto (só quem tem modelo de áudio). `preferredModel` é o modelo de texto escolhido para o
   * uso, que alguns provedores (Gemini) usam para ouvir; os demais têm modelo de transcrição próprio.
   */
  transcribe?(
    apiKey: string,
    request: TranscriptionRequest,
    preferredModel?: string,
  ): Promise<{ text: string; model: string }>
}

export type ProviderAdapters = Readonly<Record<AiProviderId, ProviderAdapter>>

/** Configuração da Central de IA (banco). */
export interface AiConfigStore {
  /** Modelo que atende o uso agora (o próprio ou o padrão); null = IA desligada para ele. */
  modelFor(purpose: string): Promise<ModelRef | null>
  /** Chave do provedor; null = não conectado. */
  apiKey(provider: AiProviderId): Promise<string | null>
  /** Prompt de sistema do uso e o do padrão. */
  promptFor(purpose: string): Promise<PromptSet>
  /** Preço que vale para o modelo; null = sem preço cadastrado. */
  priceFor(model: ModelRef): Promise<PriceInfo | null>
  /** Orçamento do mês e quanto já foi gasto. */
  budget(): Promise<BudgetStatus>
}

export interface UsageEntry {
  readonly purpose: string
  readonly kind: 'texto' | 'transcricao'
  readonly model: ModelRef
  readonly ok: boolean
  readonly durationMs: number
  readonly usage: TokenUsage | null
  readonly cost: CostEstimate | null
  readonly actorId: string | null
  readonly error: string | null
}

/** Registro de cada chamada (custo e erros). Falhar ao registrar não derruba a resposta. */
export interface UsageRecorder {
  record(entry: UsageEntry): Promise<void>
}

/** Transporte HTTP (fetch com tempo limite). Injetado para os adaptadores serem testáveis. */
export interface HttpResponse {
  readonly ok: boolean
  readonly status: number
  /** JSON da resposta (ou `{ raw }` quando não é JSON). Leia com `pick` (./providers/http.ts). */
  readonly body: unknown
}

export interface HttpRequest {
  readonly method?: 'GET' | 'POST'
  readonly headers?: Record<string, string>
  /** Corpo JSON. */
  readonly body?: unknown
  /** Corpo multipart (upload de áudio). Exclusivo com `body`. */
  readonly form?: FormData
  readonly timeoutMs?: number
}

export type HttpTransport = (url: string, request?: HttpRequest) => Promise<HttpResponse>
