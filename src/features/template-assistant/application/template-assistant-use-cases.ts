import type { SourceTextReader, TemplateSuggestionGateway } from './ports'
import {
  checkFile,
  checkSource,
  verifySuggestion,
  type DocumentKind,
  type TemplateSuggestion,
} from '../domain/template-assistant'
import type { Result } from '@/shared/kernel/result'
import type { VariableDef } from '@/shared/kernel/template'

export interface TemplateAssistantUseCases {
  /** Lê o texto de um PDF ou .txt, já limpo e dentro do limite. */
  readFile(file: File): Promise<Result<string>>
  /** Pede à IA o modelo do documento (texto já limpo, ou colado à mão). */
  suggest(
    kind: DocumentKind,
    text: string,
    catalog: readonly VariableDef[],
  ): Promise<Result<TemplateSuggestion>>
}

export function createTemplateAssistantUseCases(deps: {
  gateway: TemplateSuggestionGateway
  reader: SourceTextReader
}): TemplateAssistantUseCases {
  return {
    async readFile(file) {
      const kind = checkFile(file)
      if (!kind.ok) return kind
      const text = await deps.reader.read(file, kind.value)
      return text.ok ? checkSource(text.value) : text
    },
    async suggest(kind, text, catalog) {
      const source = checkSource(text)
      if (!source.ok) return source
      const suggestion = await deps.gateway.suggest(kind, source.value, catalog)
      return suggestion.ok ? verifySuggestion(suggestion.value, catalog) : suggestion
    },
  }
}
