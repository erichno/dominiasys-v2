import type { DocumentKind, SourceFileKind, TemplateSuggestion } from '../domain/template-assistant'
import type { Result } from '@/shared/kernel/result'
import type { VariableDef } from '@/shared/kernel/template'

/** A IA (no servidor) lê o texto de um documento e devolve o modelo com as variáveis do catálogo. */
export interface TemplateSuggestionGateway {
  suggest(
    kind: DocumentKind,
    text: string,
    catalog: readonly VariableDef[],
  ): Promise<Result<TemplateSuggestion>>
}

/** Arquivo → texto, no navegador (o PDF não sobe inteiro: só o texto vai para a IA). */
export interface SourceTextReader {
  read(file: File, kind: SourceFileKind): Promise<Result<string>>
}
