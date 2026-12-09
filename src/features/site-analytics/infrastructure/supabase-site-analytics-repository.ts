import type { AccessReportReader, VisitRecorder } from '../application/ports'
import { parseReport, type AccessReport } from '../domain/report'
import type { VisitEvent } from '../domain/visit'
import { fromQuery } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { ok, type Result } from '@/shared/kernel/result'

/** Visitas e relatório de acessos no Supabase (funções `track_site_visit` e `site_access_report`). */
export class SupabaseSiteAnalyticsRepository implements VisitRecorder, AccessReportReader {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async record(event: VisitEvent): Promise<void> {
    // A função do banco descarta em silêncio o que não reconhece; aqui também não há o que mostrar de erro.
    await this.client.rpc('track_site_visit', { p: event })
  }

  async load(from: string, to: string): Promise<Result<AccessReport>> {
    const result = fromQuery(await this.client.rpc('site_access_report', { p_from: from, p_to: to }))
    return result.ok ? ok(parseReport(result.value)) : result
  }
}
