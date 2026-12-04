// Caso de uso central: "responda este pedido para este USO". Quem chama não sabe (nem precisa saber)
// qual provedor ou modelo está por trás — isso é decidido na Central de IA.
import {
  AiError,
  DEFAULT_MAX_TOKENS,
  DEFAULT_TIMEOUT_MS,
  isPurposeKey,
  type AiCallContext,
  type CompletionRequest,
  type CompletionResult,
  type ModelRef,
} from './domain.ts'
import type { AiConfigStore, ProviderAdapters, UsageRecorder } from './ports.ts'

export interface AiGateway {
  /** Texto do modelo configurado para o uso. Falha com AiError (mensagem pronta para a tela). */
  complete(context: AiCallContext, request: CompletionRequest): Promise<CompletionResult>
  /** Há modelo para o uso? (para a funcionalidade decidir se oferece o recurso) */
  isAvailable(purpose: string): Promise<boolean>
  /** Chamada direta a um modelo, sem passar pela escolha do uso (teste na Central de IA). */
  completeWith(model: ModelRef, context: AiCallContext, request: CompletionRequest): Promise<CompletionResult>
}

export interface AiGatewayDeps {
  readonly config: AiConfigStore
  readonly providers: ProviderAdapters
  readonly usage: UsageRecorder
  readonly now?: () => number
}

const NOT_CONFIGURED = new AiError(
  'A IA ainda não está configurada para este recurso. Peça ao superadmin para escolher um modelo na Central de IA.',
  409,
)
const KEY_MISSING = new AiError(
  'A chave do provedor deste modelo não está mais cadastrada. Peça ao superadmin para conectá-la de novo na Central de IA.',
  409,
)

export function createAiGateway({ config, providers, usage, now = Date.now }: AiGatewayDeps): AiGateway {
  function checkRequest(context: AiCallContext, request: CompletionRequest) {
    if (!isPurposeKey(context.purpose)) throw new AiError('Uso de IA inválido.', 400)
    if (!request.user.trim()) throw new AiError('O pedido para a IA está vazio.', 400)
  }

  async function run(model: ModelRef, context: AiCallContext, request: CompletionRequest) {
    const apiKey = await config.apiKey(model.provider)
    if (!apiKey) throw KEY_MISSING

    const started = now()
    const record = (ok: boolean, tokens: CompletionResult['usage'], error: string | null) =>
      usage
        .record({
          purpose: context.purpose,
          model,
          ok,
          durationMs: Math.max(0, now() - started),
          usage: tokens,
          actorId: context.actorId ?? null,
          error: error?.slice(0, 300) ?? null,
        })
        .catch(() => undefined)

    try {
      const answer = await providers[model.provider].complete(apiKey, model.modelId, {
        ...request,
        maxTokens: request.maxTokens ?? DEFAULT_MAX_TOKENS,
        timeoutMs: request.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      })
      await record(true, answer.usage, null)
      return { text: answer.text, model, usage: answer.usage }
    } catch (error) {
      const failure =
        error instanceof AiError ? error : new AiError('Falha inesperada ao falar com o provedor de IA.', 502)
      await record(false, null, failure.message)
      throw failure
    }
  }

  return {
    async complete(context, request) {
      checkRequest(context, request)
      const model = await config.modelFor(context.purpose)
      if (!model) throw NOT_CONFIGURED
      return run(model, context, request)
    },

    async isAvailable(purpose) {
      return isPurposeKey(purpose) && (await config.modelFor(purpose)) !== null
    },

    async completeWith(model, context, request) {
      checkRequest(context, request)
      return run(model, context, request)
    },
  }
}
