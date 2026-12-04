import type { ReactNode } from 'react'
import type { ProposalsServices } from '../application/services'
import { ProposalsContext } from './proposals-context'

/** Entrega os casos de uso das propostas às telas. A raiz de composição (src/app) fornece os `services`. */
export function ProposalsProvider({
  services,
  children,
}: {
  services: ProposalsServices
  children: ReactNode
}) {
  return <ProposalsContext.Provider value={services}>{children}</ProposalsContext.Provider>
}
