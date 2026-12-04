import { createContext, useContext } from 'react'
import type { ProposalsServices } from '../application/services'

export const ProposalsContext = createContext<ProposalsServices | undefined>(undefined)

export function useProposals(): ProposalsServices {
  const services = useContext(ProposalsContext)
  if (!services) throw new Error('useProposals deve ser usado dentro de <ProposalsProvider>.')
  return services
}
