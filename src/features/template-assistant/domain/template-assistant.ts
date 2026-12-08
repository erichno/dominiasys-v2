import { appError, err, ok, type Result } from '@/shared/kernel/result'
import { unknownVariables, type VariableDef } from '@/shared/kernel/template'

/** O que o documento importado vai virar. Define o uso de IA e a lista de variáveis aceitas. */
export type DocumentKind = 'contrato' | 'proposta'

/** Uso registrado na Central de IA (migration 20261210000000) para cada tipo de documento. */
export const PURPOSE_OF: Record<DocumentKind, string> = {
  contrato: 'contratos.modelo',
  proposta: 'propostas.modelo',
}

export const MIN_SOURCE_CHARS = 40
/** Mesmo teto da Edge Function `ai-template`: um documento inteiro volta reescrito pela IA. */
export const MAX_SOURCE_CHARS = 40_000
export const MAX_FILE_BYTES = 15 * 1024 * 1024

export interface Replacement {
  readonly original: string
  readonly key: string
}

/** Modelo proposto pela IA, ainda não aplicado. */
export interface TemplateSuggestion {
  readonly name: string
  readonly description: string
  readonly body: string
  /** Trechos do original trocados por variável (para a pessoa conferir). */
  readonly replacements: readonly Replacement[]
  /** O que a IA deixou para revisão humana. */
  readonly review: readonly string[]
}

export type SourceFileKind = 'pdf' | 'texto'

/** Aceita PDF e texto puro (.txt/.md). Word e imagens não: peça para salvar como PDF ou colar o texto. */
export function checkFile(file: { name: string; size: number; type: string }): Result<SourceFileKind> {
  if (file.size === 0) return err(appError('file-empty', 'O arquivo está vazio.'))
  if (file.size > MAX_FILE_BYTES) {
    return err(appError('file-too-big', 'O arquivo passa de 15 MB. Envie um PDF menor ou cole o texto.'))
  }
  const name = file.name.toLowerCase()
  if (file.type === 'application/pdf' || name.endsWith('.pdf')) return ok('pdf')
  if (file.type.startsWith('text/') || /\.(txt|md|markdown)$/.test(name)) return ok('texto')
  return err(
    appError(
      'file-unsupported',
      'Use um PDF (ou um .txt). Se o documento está em Word, salve como PDF; se está numa imagem, cole o texto.',
    ),
  )
}

/** Texto vindo de PDF/colagem: sem espaços sobrando, no máximo uma linha em branco seguida. */
export function normalizeSource(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .replace(/ /g, ' ')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function checkSource(text: string): Result<string> {
  const clean = normalizeSource(text)
  if (clean.length < MIN_SOURCE_CHARS) {
    return err(
      appError(
        'source-too-short',
        'Não encontrei texto suficiente. Se o PDF é uma imagem escaneada, cole o texto do documento.',
      ),
    )
  }
  if (clean.length > MAX_SOURCE_CHARS) {
    return err(
      appError(
        'source-too-long',
        `O documento tem ${clean.length.toLocaleString('pt-BR')} caracteres e o limite é ${MAX_SOURCE_CHARS.toLocaleString('pt-BR')}. Importe por partes.`,
      ),
    )
  }
  return ok(clean)
}

/**
 * Última conferência antes de a pessoa ver a sugestão: o servidor já barra variável fora da lista, mas o
 * navegador não confia — uma sugestão com variável inexistente nunca chega ao editor.
 */
export function verifySuggestion(
  suggestion: TemplateSuggestion,
  catalog: readonly VariableDef[],
): Result<TemplateSuggestion> {
  if (suggestion.body.trim() === '') {
    return err(appError('suggestion-empty', 'A IA devolveu um modelo vazio. Tente de novo.'))
  }
  const unknown = unknownVariables(suggestion.body, catalog)
  if (unknown.length > 0) {
    return err(
      appError(
        'suggestion-unknown-variable',
        `A IA usou variáveis que não existem (${unknown.join(', ')}). Tente de novo.`,
      ),
    )
  }
  return ok(suggestion)
}
