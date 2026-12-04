// Comandos da Central de IA — validação PURA (sem Deno, sem rede, sem banco), testada com Vitest.
// O handler (index.ts) só orquestra: valida aqui, fala com o provedor e grava.
import {
  AiError,
  isAiProviderId,
  parseApiKey,
  type AiProviderId,
  type ModelRef,
} from '../_shared/ai/domain.ts'

export type AiSettingsCommand =
  | { readonly action: 'connect'; readonly provider: AiProviderId; readonly apiKey: string }
  | { readonly action: 'refresh'; readonly provider: AiProviderId }
  | { readonly action: 'disconnect'; readonly provider: AiProviderId }
  | { readonly action: 'test'; readonly model: ModelRef }

/** Lê o corpo da requisição como um comando válido, ou devolve o erro para a tela. */
export function parseCommand(body: Record<string, unknown>): AiSettingsCommand | AiError {
  const provider = body.provider
  if (!['connect', 'refresh', 'disconnect', 'test'].includes(String(body.action))) {
    return new AiError('Ação desconhecida.', 400)
  }
  if (!isAiProviderId(provider)) return new AiError('Escolha um provedor válido.', 400)

  switch (body.action) {
    case 'connect': {
      const apiKey = parseApiKey(body.apiKey)
      return apiKey instanceof AiError ? apiKey : { action: 'connect', provider, apiKey }
    }
    case 'test': {
      const modelId = typeof body.modelId === 'string' ? body.modelId.trim() : ''
      if (!modelId || modelId.length > 200) return new AiError('Escolha o modelo a testar.', 400)
      return { action: 'test', model: { provider, modelId } }
    }
    case 'refresh':
      return { action: 'refresh', provider }
    default:
      return { action: 'disconnect', provider }
  }
}

/** Pergunta curta e barata para confirmar que o modelo responde. */
export const TEST_REQUEST = {
  system: 'Você responde de forma curta.',
  user: 'Responda apenas com a palavra OK.',
  maxTokens: 400,
  timeoutMs: 40_000,
} as const
