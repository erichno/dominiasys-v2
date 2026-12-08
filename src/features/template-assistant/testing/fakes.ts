// Adaptadores EM MEMÓRIA das portas — testam casos de uso e telas sem Supabase, sem rede e sem PDF de verdade.
import type { SourceTextReader, TemplateSuggestionGateway } from '../application/ports'
import type { TemplateAssistantServices } from '../application/services'
import { createTemplateAssistantUseCases } from '../application/template-assistant-use-cases'
import type { DocumentKind, SourceFileKind, TemplateSuggestion } from '../domain/template-assistant'
import { appError, err, ok, type Result } from '@/shared/kernel/result'
import type { VariableDef } from '@/shared/kernel/template'

export const suggestion = (overrides: Partial<TemplateSuggestion> = {}): TemplateSuggestion => ({
  name: 'Prestação de serviços',
  description: 'Contrato padrão.',
  body: '# Partes\n\n**CONTRATANTE:** {{cliente_nome}}, em {{data_hoje_extenso}}.',
  replacements: [{ original: 'Acme Ltda', key: 'cliente_nome' }],
  review: ['Prazo de garantia ficou fixo.'],
  ...overrides,
})

export class InMemorySuggestionGateway implements TemplateSuggestionGateway {
  result: Result<TemplateSuggestion> = ok(suggestion())
  readonly calls: { kind: DocumentKind; text: string; catalog: readonly VariableDef[] }[] = []

  async suggest(kind: DocumentKind, text: string, catalog: readonly VariableDef[]) {
    this.calls.push({ kind, text, catalog })
    return this.result
  }
}

export class InMemorySourceTextReader implements SourceTextReader {
  text = 'Contrato entre Acme Ltda e a Domínia. O valor total é R$ 5.000,00. Foro de Curitiba.'
  fail = false
  readonly reads: { name: string; kind: SourceFileKind }[] = []

  async read(file: File, kind: SourceFileKind) {
    this.reads.push({ name: file.name, kind })
    return this.fail ? err(appError('pdf-unreadable', 'Não consegui ler este PDF.')) : ok(this.text)
  }
}

export function createFakeTemplateAssistant(): {
  services: TemplateAssistantServices
  gateway: InMemorySuggestionGateway
  reader: InMemorySourceTextReader
} {
  const gateway = new InMemorySuggestionGateway()
  const reader = new InMemorySourceTextReader()
  return {
    services: { assistant: createTemplateAssistantUseCases({ gateway, reader }) },
    gateway,
    reader,
  }
}
