import { createContext, useContext } from 'react'
import type { SiteAnalyticsServices } from '../application/services'

export const SiteAnalyticsContext = createContext<SiteAnalyticsServices | undefined>(undefined)

export function useSiteAnalytics(): SiteAnalyticsServices {
  const services = useContext(SiteAnalyticsContext)
  if (!services) throw new Error('useSiteAnalytics deve ser usado dentro de <SiteAnalyticsProvider>.')
  return services
}
