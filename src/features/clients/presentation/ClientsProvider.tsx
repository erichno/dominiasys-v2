import type { ReactNode } from 'react'
import type { ClientsServices } from '../application/services'
import { ClientsContext } from './clients-context'

/** Entrega os casos de uso dos clientes às telas. A raiz de composição (src/app) fornece os `services`. */
export function ClientsProvider({ services, children }: { services: ClientsServices; children: ReactNode }) {
  return <ClientsContext.Provider value={services}>{children}</ClientsContext.Provider>
}
