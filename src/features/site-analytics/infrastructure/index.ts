import { createSiteAnalyticsUseCases } from '../application/site-analytics-use-cases'
import type { SiteAnalyticsServices } from '../application/services'
import { SupabaseSiteAnalyticsRepository } from './supabase-site-analytics-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso de acessos sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseSiteAnalytics(client: SupabaseClient): SiteAnalyticsServices {
  const repository = new SupabaseSiteAnalyticsRepository(client)
  return { analytics: createSiteAnalyticsUseCases({ recorder: repository, reader: repository }) }
}
