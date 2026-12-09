// Adaptadores EM MEMÓRIA das portas de acessos: testam casos de uso e telas sem Supabase nem rede.
import { createSiteAnalyticsUseCases } from '../application/site-analytics-use-cases'
import type { SiteAnalyticsServices } from '../application/services'
import type { AccessReport } from '../domain/report'
import type { VisitEvent } from '../domain/visit'
import { err, ok, appError } from '@/shared/kernel/result'

const zero = { views: 0, visitors: 0, sessions: 0, bounced: 0, newVisitors: 0, contacts: 0 }

export const emptyReport = (from = '2026-12-01', to = '2026-12-07'): AccessReport => ({
  from,
  to,
  current: zero,
  previous: zero,
  live: 0,
  daily: [],
  pages: [],
  sources: [],
  campaigns: [],
  devices: [],
  browsers: [],
  systems: [],
  heat: [],
})

export function createFakeSiteAnalytics(report: AccessReport | 'forbidden' = emptyReport()) {
  const visits: VisitEvent[] = []
  const loads: { from: string; to: string }[] = []
  let failRecord = false
  const services: SiteAnalyticsServices = {
    analytics: createSiteAnalyticsUseCases({
      recorder: {
        async record(event) {
          if (failRecord) throw new Error('sem rede')
          visits.push(event)
        },
      },
      reader: {
        async load(from, to) {
          loads.push({ from, to })
          return report === 'forbidden'
            ? err(appError('forbidden', 'Você não tem permissão para esta ação.'))
            : ok({ ...report, from, to })
        },
      },
    }),
  }
  return {
    services,
    visits,
    loads,
    failRecordings: () => {
      failRecord = true
    },
  }
}
