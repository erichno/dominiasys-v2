// Caso de uso central: "responda este pedido para este USO" (e "transcreva este áudio"). Quem chama não
// sabe (nem precisa saber) qual provedor, modelo, prompt ou preço está por trás — tudo isso é decidido
// na Central de IA.
import { budgetRefusal, estimateCost, estimateTranscriptionCost, type CostEstimate } from './billing.ts'
import {
  AiError,
  checkImages,
  DEFAULT_MAX_TOKENS,
  DEFAULT_TIMEOUT_MS,
  isPurposeKey,
  MAX_AUDIO_BYTES,
  type AiCallContext,
  type AiProviderId,
  type CompletionRequest,
  type CompletionResult,
  type ModelRef,
  type TokenUsage,
  type TranscriptionRequest,
  type TranscriptionResult,
} from './domain.ts'
import { resolveSystemPrompt } from './prompts.ts'
import type { AiConfigStore, ProviderAdapters, UsageEntry, UsageRecorder } from './ports.ts'

export interface AiGateway {
  /** Texto do modelo configurado para o uso. Falha com AiError (mensagem pronta para a tela). */
  complete(context: AiCallContext, request: CompletionRequest): Promise<CompletionResult>
  /** Fala → texto, por um provedor que transcreve e tenha chave. */
  transcribe(context: AiCallContext, request: TranscriptionRequest): Promise<TranscriptionResult>
  /** Há modelo para o uso? (para a funcionalidade decidir se oferece o recurso) */
  isAvailable(purpose: string): Promise<boolean>
  /**
   * Chamada direta a um modelo, sem passar pela escolha do uso nem pelo freio do orçamento
   * (teste na Central de IA, feito por quem define o orçamento).
   */
  completeWith(model: ModelRef, context: AiCallContext, request: CompletionRequest): Promise<CompletionResult>
}

export interface AiGatewayDeps {
  readonly config: AiConfigStore
  readonly providers: ProviderAdapters
  readonly usage: UsageRecorder
  readonly now?: () => number
}

/** Quem transcreve, na ordem de preferência, depois do provedor do próprio uso. */
export const TRANSCRIPTION_PROVIDERS: readonly AiProviderId[] = ['openai', 'groq', 'gemini']

const NOT_CONFIGURED = new AiError(
  'A IA ainda não está configurada para este recurso. Peça ao superadmin para escolher um modelo na Central de IA.',
  409,
)
const KEY_MISSING = new AiError(
  'A chave do provedor deste modelo não está mais cadastrada. Peça ao superadmin para conectá-la de novo na Central de IA.',
  409,
)
const NO_TRANSCRIBER = new AiError(
  'Para transcrever áudio, conecte uma chave da OpenAI, Groq ou Gemini na Central de IA.',
  409,
)

/** Pedido com imagem recusado: o motivo mais comum é o modelo não ler imagens. */
const withVisionHint = (error: unknown) =>
  error instanceof AiError && error.status === 400
    ? new AiError(`${error.message} Se o modelo não lê imagens, escolha outro na Central de IA.`, 400)
    : error

const asAiError = (error: unknown) =>
  error instanceof AiError ? error : new AiError('Falha inesperada ao falar com o provedor de IA.', 502)

export function createAiGateway({ config, providers, usage, now = Date.now }: AiGatewayDeps): AiGateway {
  function checkPurpose(context: AiCallContext) {
    if (!isPurposeKey(context.purpose)) throw new AiError('Uso de IA inválido.', 400)
  }

  async function enforceBudget() {
    const refusal = budgetRefusal(await config.budget())
    if (refusal) throw refusal
  }

  /** Executa a chamada ao provedor e registra o resultado (com custo), dê certo ou não. */
  async function tracked<T>(
    context: AiCallContext,
    kind: UsageEntry['kind'],
    model: ModelRef,
    call: () => Promise<{ value: T; usage: TokenUsage | null; model?: ModelRef }>,
    costOf: (usage: TokenUsage | null, model: ModelRef) => Promise<CostEstimate>,
  ): Promise<T> {
    const started = now()
    const record = async (entry: Pick<UsageEntry, 'ok' | 'usage' | 'error' | 'model'>) => {
      const cost = entry.ok ? await costOf(entry.usage, entry.model).catch(() => null) : null
      await usage
        .record({
          ...entry,
          purpose: context.purpose,
          kind,
          durationMs: Math.max(0, now() - started),
          cost,
          actorId: context.actorId ?? null,
          error: entry.error?.slice(0, 300) ?? null,
        })
        .catch(() => undefined)
    }
    try {
      const result = await call()
      await record({ ok: true, usage: result.usage, error: null, model: result.model ?? model })
      return result.value
    } catch (error) {
      const failure = asAiError(error)
      await record({ ok: false, usage: null, error: failure.message, model })
      throw failure
    }
  }

  async function run(model: ModelRef, context: AiCallContext, request: CompletionRequest) {
    if (!request.user.trim()) throw new AiError('O pedido para a IA está vazio.', 400)
    const badImages = checkImages(request.images)
    if (badImages) throw badImages
    const system = resolveSystemPrompt(await config.promptFor(context.purpose), request.system)
    if (system instanceof AiError) throw system
    const apiKey = await config.apiKey(model.provider)
    if (!apiKey) throw KEY_MISSING

    return tracked(
      context,
      'texto',
      model,
      async () => {
        const answer = await providers[model.provider]
          .complete(apiKey, model.modelId, {
            ...request,
            system,
            maxTokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
            timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
          })
          .catch((error: unknown) => {
            throw request.images?.length ? withVisionHint(error) : error
          })
        return { value: { text: answer.text, model, usage: answer.usage }, usage: answer.usage }
      },
      async (tokens, used) => estimateCost(await config.priceFor(used), tokens),
    )
  }

  /** Primeiro provedor que transcreve e tem chave: o do modelo do uso, depois a ordem padrão. */
  async function transcriber(purpose: string) {
    const assigned = await config.modelFor(purpose)
    const order = [...new Set([...(assigned ? [assigned.provider] : []), ...TRANSCRIPTION_PROVIDERS])]
    for (const provider of order) {
      if (!providers[provider].transcribe) continue
      const apiKey = await config.apiKey(provider)
      if (apiKey)
        return { provider, apiKey, preferred: assigned?.provider === provider ? assigned.modelId : undefined }
    }
    return null
  }

  return {
    async complete(context, request) {
      checkPurpose(context)
      const model = await config.modelFor(context.purpose)
      if (!model) throw NOT_CONFIGURED
      await enforceBudget()
      return run(model, context, request)
    },

    async transcribe(context, request) {
      checkPurpose(context)
      if (request.audio.byteLength === 0) throw new AiError('O áudio está vazio.', 400)
      if (request.audio.byteLength > MAX_AUDIO_BYTES) {
        throw new AiError('O áudio passa de 25 MB. Envie um trecho menor.', 413)
      }
      if (!/^audio\/[a-z0-9.+-]+/i.test(request.mime))
        throw new AiError('Formato de áudio não reconhecido.', 400)
      const chosen = await transcriber(context.purpose)
      if (!chosen) throw NO_TRANSCRIBER
      await enforceBudget()

      const adapter = providers[chosen.provider]
      const placeholder: ModelRef = { provider: chosen.provider, modelId: chosen.preferred ?? 'transcricao' }
      return tracked(
        context,
        'transcricao',
        placeholder,
        async () => {
          const heard = await adapter.transcribe!(
            chosen.apiKey,
            { ...request, language: request.language ?? 'pt', timeoutMs: request.timeoutMs ?? 120_000 },
            chosen.preferred,
          )
          const model: ModelRef = { provider: chosen.provider, modelId: heard.model }
          return { value: { text: heard.text, model }, usage: null, model }
        },
        async (_tokens, used) => estimateTranscriptionCost(await config.priceFor(used)),
      )
    },

    async isAvailable(purpose) {
      return isPurposeKey(purpose) && (await config.modelFor(purpose)) !== null
    },

    async completeWith(model, context, request) {
      checkPurpose(context)
      return run(model, context, request)
    },
  }
}
