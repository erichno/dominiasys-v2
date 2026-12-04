// Domínio da IA no servidor — PURO (sem Deno, sem rede, sem banco), testado com Vitest.
//
// O resto do sistema fala em USOS ("padrao", "propostas.resumo"…), nunca em provedor ou modelo.
// Quem decide o modelo de cada uso é o banco (public.ai_model_for), configurado na Central de IA.

/** Provedores com adaptador. Novo provedor = linha em public.ai_providers + adaptador em ./providers. */
export const AI_PROVIDER_IDS = ['anthropic', 'openai', 'gemini', 'groq', 'nvidia'] as const
export type AiProviderId = (typeof AI_PROVIDER_IDS)[number]

export const isAiProviderId = (value: unknown): value is AiProviderId =>
  typeof value === 'string' && (AI_PROVIDER_IDS as readonly string[]).includes(value)

/** Uso padrão: atende quem não tem modelo próprio. */
export const DEFAULT_PURPOSE = 'padrao'

/** Mesmo formato de public.ai_purposes.key: "padrao", "propostas.resumo". */
export const isPurposeKey = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 80 && /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/.test(value)

export interface ModelInfo {
  readonly id: string
  readonly label: string
}

export interface ModelRef {
  readonly provider: AiProviderId
  readonly modelId: string
}

export interface TokenUsage {
  readonly input: number
  readonly output: number
}

export interface CompletionRequest {
  /**
   * Instruções fixas (papel, regras, formato). Opcional: o prompt do USO, editável na Central de IA
   * (registrado com register_ai_purpose), vence este. Este só vale se o uso não tiver nenhum.
   */
  readonly system?: string
  /** O pedido. */
  readonly user: string
  /** Teto de tokens da resposta. */
  readonly maxTokens?: number
  /** Tempo máximo de espera, em ms. */
  readonly timeoutMs?: number
}

/** O pedido como chega ao provedor: o prompt de sistema já decidido. */
export interface ProviderRequest extends CompletionRequest {
  readonly system: string
}

export interface CompletionResult {
  readonly text: string
  readonly model: ModelRef
  readonly usage: TokenUsage | null
}

/** Áudio para transcrever (fala → texto). */
export interface TranscriptionRequest {
  readonly audio: Uint8Array
  /** Ex.: audio/webm, audio/mpeg, audio/wav. */
  readonly mime: string
  /** Idioma falado (ISO 639-1). Padrão: pt. */
  readonly language?: string
  readonly timeoutMs?: number
}

export interface TranscriptionResult {
  readonly text: string
  readonly model: ModelRef
}

/** Teto de áudio por chamada (limite da API de transcrição da OpenAI). */
export const MAX_AUDIO_BYTES = 25 * 1024 * 1024

/** Quem pede e para quê: o uso escolhe o modelo; o ator vai para o registro de uso. */
export interface AiCallContext {
  readonly purpose: string
  readonly actorId?: string | null
}

/** Erro com mensagem pronta para a tela (em português, NUNCA com a chave). `status` é o HTTP sugerido. */
export class AiError extends Error {
  readonly status: number
  constructor(message: string, status = 502) {
    super(message)
    this.name = 'AiError'
    this.status = status
  }
}

export const DEFAULT_MAX_TOKENS = 2048
export const DEFAULT_TIMEOUT_MS = 90_000

/** Chave de API colada pela pessoa: sem espaços nem caracteres de controle, tamanho plausível. */
export function parseApiKey(raw: unknown): string | AiError {
  const key = typeof raw === 'string' ? raw.trim() : ''
  if (!key) return new AiError('Cole a chave de API do provedor.', 400)
  if (!/^[\x21-\x7E]{8,400}$/.test(key)) {
    return new AiError('A chave tem espaços ou caracteres estranhos. Copie de novo, sem sobras.', 400)
  }
  return key
}

/** Esconde a chave em qualquer texto que vá para log ou tela. */
export const redact = (text: string, secret?: string | null): string =>
  secret ? text.split(secret).join('•••') : text

/** Catálogo limpo: sem ids vazios nem repetidos, na ordem em que o provedor devolveu. */
export function normalizeModels(models: readonly ModelInfo[]): ModelInfo[] {
  const seen = new Set<string>()
  const out: ModelInfo[] = []
  for (const model of models) {
    const id = model.id.trim()
    if (!id || id.length > 200 || seen.has(id)) continue
    seen.add(id)
    out.push({ id, label: (model.label.trim() || id).slice(0, 200) })
  }
  return out
}
