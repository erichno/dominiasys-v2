import type { TemplateSuggestionGateway } from '../application/ports'
import type { DocumentKind, TemplateSuggestion } from '../domain/template-assistant'
import { invokeFunction } from '@/shared/infrastructure/edge-functions'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError } from '@/shared/kernel/result'
import type { VariableDef } from '@/shared/kernel/template'

const UNREACHABLE = appError(
  'ai-template-unreachable',
  'Não foi possível falar com o serviço de modelos. Verifique se a função "ai-template" está publicada e se este endereço consta em ALLOWED_ORIGINS.',
)

/** O texto e a lista de variáveis vão à Edge Function `ai-template`; a chave da IA fica lá. */
export class SupabaseTemplateSuggestionGateway implements TemplateSuggestionGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  suggest(kind: DocumentKind, text: string, catalog: readonly VariableDef[]) {
    return invokeFunction<TemplateSuggestion>(
      this.client,
      'ai-template',
      {
        kind,
        text,
        catalog: catalog.map(({ key, label, group }) => ({ key, label, group })),
      },
      UNREACHABLE,
    )
  }
}
