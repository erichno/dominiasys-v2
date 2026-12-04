// Prompts de sistema editáveis. A ordem que vale numa chamada (no servidor) é: o texto editado na
// Central → o prompt padrão do uso → o que o recurso enviar no código → o prompt do "Padrão do sistema".
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export const MAX_PROMPT_CHARS = 20_000

/** Texto que substitui o prompt padrão de um uso. */
export interface AiPromptOverride {
  readonly purpose: string
  readonly text: string
  readonly updatedAt: string
}

/** Cada vez que o prompt de um uso mudou: um texto salvo ou a volta ao padrão. */
export interface PromptHistoryEntry {
  readonly id: number
  readonly occurredAt: string
  readonly kind: 'texto' | 'padrao'
  readonly text: string | null
}

export type PromptSource = 'editado' | 'padrao_do_uso' | 'herdado'

export interface PromptView {
  /** Texto em vigor (null = o uso não tem prompt próprio). */
  readonly text: string | null
  readonly source: PromptSource
  readonly defaultText: string | null
  readonly updatedAt: string | null
}

/** O prompt de um uso como a tela mostra: o editado, senão o padrão registrado, senão herdado. */
export function promptView(
  purpose: { key: string; defaultPrompt: string | null },
  overrides: readonly AiPromptOverride[],
): PromptView {
  const edited = overrides.find((o) => o.purpose === purpose.key)
  if (edited) {
    return {
      text: edited.text,
      source: 'editado',
      defaultText: purpose.defaultPrompt,
      updatedAt: edited.updatedAt,
    }
  }
  return purpose.defaultPrompt
    ? {
        text: purpose.defaultPrompt,
        source: 'padrao_do_uso',
        defaultText: purpose.defaultPrompt,
        updatedAt: null,
      }
    : { text: null, source: 'herdado', defaultText: null, updatedAt: null }
}

export function parsePromptText(raw: string): Result<string> {
  const text = raw.trim()
  if (!text)
    return err(
      appError('prompt-required', 'Escreva o prompt. Para usar o padrão, clique em “Voltar ao padrão”.'),
    )
  if (text.length > MAX_PROMPT_CHARS) {
    return err(
      appError(
        'prompt-too-long',
        `O prompt passa de ${MAX_PROMPT_CHARS.toLocaleString('pt-BR')} caracteres.`,
      ),
    )
  }
  return ok(text)
}
