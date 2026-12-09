import type { ReactNode } from 'react'
import type { SiteAnalyticsServices } from '../application/services'
import { SiteAnalyticsContext } from './site-analytics-context'

/** Entrega os casos de uso de acessos às telas. A raiz de composição (src/app) fornece os `services`. */
export function SiteAnalyticsProvider({
  services,
  children,
}: {
  services: SiteAnalyticsServices
  children: ReactNode
}) {
  return <SiteAnalyticsContext.Provider value={services}>{children}</SiteAnalyticsContext.Provider>
}
