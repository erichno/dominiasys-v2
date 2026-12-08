import type { ReactNode } from 'react'
import type { CompanyServices } from '../application/services'
import { CompanyContext } from './company-context'

/** Entrega os casos de uso do perfil da empresa às telas. A raiz de composição (src/app) fornece os `services`. */
export function CompanyProvider({ services, children }: { services: CompanyServices; children: ReactNode }) {
  return <CompanyContext.Provider value={services}>{children}</CompanyContext.Provider>
}
