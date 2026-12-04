// Qual prompt de sistema vale numa chamada — PURO, testado com Vitest.
import { AiError } from './domain.ts'

/** Prompts guardados no banco para um uso (public.ai_prompt_for). */
export interface PromptSet {
  /** O texto próprio do uso (editado na Central) ou o padrão registrado na migration. */
  readonly own: string | null
  /** O prompt do uso `padrao`, para quem não tem nenhum. */
  readonly fallback: string | null
}

/**
 * Ordem: o prompt do uso (o editado na Central vence o registrado) → o que o código mandou → o do padrão.
 * Assim o superadmin sempre consegue ajustar o texto sem mudar código.
 */
export function resolveSystemPrompt(prompts: PromptSet, fromCode?: string): string | AiError {
  const chosen = [prompts.own, fromCode, prompts.fallback].find((text) => text && text.trim())
  return (
    chosen?.trim() ??
    new AiError('Este uso da IA não tem prompt de sistema. Cadastre um na Central de IA.', 409)
  )
}
