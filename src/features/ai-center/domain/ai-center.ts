// Central de IA — modelo de domínio (puro). A regra que decide o modelo de cada uso mora no banco
// (public.ai_model_for); `effectiveModel` só a espelha para mostrar na tela.
import type { AiPrice } from './pricing'
import type { AiPromptOverride } from './prompts'

/** Uso padrão: atende todo recurso de IA que não tenha modelo próprio. */
export const DEFAULT_PURPOSE = 'padrao'

export interface AiProvider {
  readonly id: string
  readonly label: string
  readonly connected: boolean
  /** 4 últimos caracteres da chave cadastrada. */
  readonly secretHint: string | null
  readonly connectedAt: string | null
  readonly modelsFetchedAt: string | null
}

export interface ModelRef {
  readonly provider: string
  readonly modelId: string
}

export interface AiModel extends ModelRef {
  readonly label: string
  readonly enabled: boolean
}

/** Um uso da IA no sistema (registrado pela funcionalidade que usa IA). */
export interface AiPurpose {
  readonly key: string
  readonly label: string
  readonly hint: string
  /** Prompt que a funcionalidade registrou (vale quando ninguém editou o do uso). */
  readonly defaultPrompt: string | null
}

export interface AiAssignment {
  readonly purpose: string
  readonly model: ModelRef
}

/** Chamadas dos últimos 30 dias de um uso. */
export interface PurposeUsage {
  readonly purpose: string
  readonly calls: number
  readonly errors: number
  readonly inputTokens: number
  readonly outputTokens: number
}

/** Tudo que a Central de IA mostra, num retrato só. */
export interface AiCenter {
  readonly providers: readonly AiProvider[]
  readonly models: readonly AiModel[]
  readonly purposes: readonly AiPurpose[]
  readonly assignments: readonly AiAssignment[]
  readonly usage: readonly PurposeUsage[]
  /** Prompts editados na Central (os demais usos seguem o prompt padrão). */
  readonly prompts: readonly AiPromptOverride[]
  readonly prices: readonly AiPrice[]
}

/** Provedores que transcrevem áudio, na ordem em que o servidor os procura. */
export const TRANSCRIBING_PROVIDERS: readonly string[] = ['openai', 'groq', 'gemini']

export const transcribes = (providerId: string) => TRANSCRIBING_PROVIDERS.includes(providerId)

/** Há provedor conectado que transcreve? */
export const canTranscribe = (center: AiCenter) =>
  center.providers.some((p) => p.connected && transcribes(p.id))

export const sameModel = (a: ModelRef, b: ModelRef) => a.provider === b.provider && a.modelId === b.modelId

/** Valor estável para listas de seleção: "openai/gpt-x". O id do provedor nunca tem "/". */
export const modelKey = (ref: ModelRef) => `${ref.provider}/${ref.modelId}`

export function parseModelKey(key: string): ModelRef | null {
  const slash = key.indexOf('/')
  if (slash <= 0 || slash === key.length - 1) return null
  return { provider: key.slice(0, slash), modelId: key.slice(slash + 1) }
}

const findModel = (center: AiCenter, ref: ModelRef) => center.models.find((m) => sameModel(m, ref))

/** Modelo que pode atender um uso: está no catálogo, habilitado, e o provedor está conectado. */
export function isUsable(center: AiCenter, ref: ModelRef): boolean {
  const model = findModel(center, ref)
  const provider = center.providers.find((p) => p.id === ref.provider)
  return Boolean(model?.enabled && provider?.connected)
}

/** Modelos que podem ser escolhidos para um uso, agrupáveis por provedor. */
export const assignableModels = (center: AiCenter): AiModel[] =>
  center.models.filter((model) => isUsable(center, model))

export const assignmentOf = (center: AiCenter, purpose: string): ModelRef | null =>
  center.assignments.find((a) => a.purpose === purpose)?.model ?? null

export type ModelSource = 'proprio' | 'padrao'

/** Quem responde por um uso agora: o modelo próprio, senão o padrão, senão ninguém. */
export function effectiveModel(
  center: AiCenter,
  purpose: string,
): { model: AiModel; source: ModelSource } | null {
  const candidates: [ModelRef | null, ModelSource][] = [
    [purpose === DEFAULT_PURPOSE ? null : assignmentOf(center, purpose), 'proprio'],
    [assignmentOf(center, DEFAULT_PURPOSE), 'padrao'],
  ]
  for (const [ref, source] of candidates) {
    const model = ref && isUsable(center, ref) ? findModel(center, ref) : undefined
    if (model) return { model, source }
  }
  return null
}

/** Usos que escolheram este modelo (desabilitá-lo deixaria esses usos sem o modelo escolhido). */
export const purposesUsing = (center: AiCenter, ref: ModelRef): AiPurpose[] =>
  center.purposes.filter((purpose) => {
    const assigned = assignmentOf(center, purpose.key)
    return assigned !== null && sameModel(assigned, ref)
  })

export const usageOf = (center: AiCenter, purpose: string): PurposeUsage | undefined =>
  center.usage.find((u) => u.purpose === purpose)

export const modelLabel = (center: AiCenter, ref: ModelRef): string => {
  const provider = center.providers.find((p) => p.id === ref.provider)?.label ?? ref.provider
  return `${provider} · ${findModel(center, ref)?.label ?? ref.modelId}`
}
