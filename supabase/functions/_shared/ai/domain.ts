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

/** Formatos de imagem que os quatro protocolos aceitam. */
export const AI_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'] as const
export type AiImageMime = (typeof AI_IMAGE_MIMES)[number]

/** Imagem junto do pedido (modelos com visão), em base64 sem o prefixo `data:`. */
export interface AiImage {
  readonly mime: AiImageMime
  readonly data: string
}

/** Teto por pedido: 6 imagens de até 5 MB cada (o limite mais baixo entre os provedores é o da Anthropic). */
export const MAX_IMAGES = 6
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024

/** Tamanho em bytes do conteúdo de um base64 (sem decodificar). */
export const base64Bytes = (data: string): number =>
  Math.floor((data.length * 3) / 4) - (data.endsWith('==') ? 2 : data.endsWith('=') ? 1 : 0)

/** Confere as imagens do pedido; null = estão boas. */
export function checkImages(images: readonly AiImage[] | undefined): AiError | null {
  if (!images || images.length === 0) return null
  if (images.length > MAX_IMAGES) return new AiError(`Envie no máximo ${MAX_IMAGES} imagens por pedido.`, 400)
  for (const [index, image] of images.entries()) {
    const which = images.length > 1 ? ` ${index + 1}` : ''
    if (!(AI_IMAGE_MIMES as readonly string[]).includes(image.mime)) {
      return new AiError(`A imagem${which} precisa ser JPG, PNG ou WebP.`, 400)
    }
    if (!image.data || image.data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image.data)) {
      return new AiError(`A imagem${which} não chegou inteira. Envie de novo.`, 400)
    }
    if (base64Bytes(image.data) > MAX_IMAGE_BYTES) {
      return new AiError(`A imagem${which} passa de 5 MB. Reduza o tamanho e envie de novo.`, 413)
    }
  }
  return null
}

export interface CompletionRequest {
  /**
   * Instruções fixas (papel, regras, formato). Opcional: o prompt do USO, editável na Central de IA
   * (registrado com register_ai_purpose), vence este. Este só vale se o uso não tiver nenhum.
   */
  readonly system?: string
  /** O pedido. */
  readonly user: string
  /**
   * Imagens para o modelo olhar (só modelos com visão). Vão na ordem da lista; cite-as no pedido como
   * "Imagem 1", "Imagem 2"… Modelo sem visão recusa, e o erro volta explicado.
   */
  readonly images?: readonly AiImage[]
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
