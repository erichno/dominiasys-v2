import type { SiteAnalyticsUseCases } from './site-analytics-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface SiteAnalyticsServices {
  readonly analytics: SiteAnalyticsUseCases
}
