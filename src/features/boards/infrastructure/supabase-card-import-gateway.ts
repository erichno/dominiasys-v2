import type { CardImportGateway } from '../application/ports'
import type { ImportContext } from '../domain/import-cards'
import { invokeFunction } from '@/shared/infrastructure/edge-functions'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, ok } from '@/shared/kernel/result'

const UNREACHABLE = appError(
  'ai-board-import-unreachable',
  'Não foi possível falar com o serviço de importação. Verifique se a função "ai-board-import" está publicada e se este endereço consta em ALLOWED_ORIGINS.',
)

/** A lista e o que o quadro já tem vão à Edge Function `ai-board-import`; a chave da IA fica lá. */
export class SupabaseCardImportGateway implements CardImportGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async suggest(text: string, context: ImportContext) {
    const result = await invokeFunction<{ items?: unknown }>(
      this.client,
      'ai-board-import',
      {
        text,
        today: context.today,
        columns: context.columns.map((c) => ({ id: c.id, title: c.title, isDone: c.isDone })),
        people: context.people.flatMap((p) => (p.fullName ? [{ id: p.id, name: p.fullName }] : [])),
        openCards: context.openCards.map((c) => ({ number: c.number, title: c.title })),
      },
      UNREACHABLE,
    )
    if (!result.ok) return result
    return ok(Array.isArray(result.value.items) ? result.value.items : [])
  }
}
