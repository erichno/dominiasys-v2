import type { ReactNode } from 'react'
import type { ContractsServices } from '../application/services'
import { ContractsContext } from './contracts-context'

/** Entrega os casos de uso dos contratos às telas. A raiz de composição (src/app) fornece os `services`. */
export function ContractsProvider({
  services,
  children,
}: {
  services: ContractsServices
  children: ReactNode
}) {
  return <ContractsContext.Provider value={services}>{children}</ContractsContext.Provider>
}
