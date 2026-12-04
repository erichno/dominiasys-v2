import { createContext, useContext } from 'react'
import type { ContractsServices } from '../application/services'

export const ContractsContext = createContext<ContractsServices | undefined>(undefined)

export function useContracts(): ContractsServices {
  const services = useContext(ContractsContext)
  if (!services) throw new Error('useContracts deve ser usado dentro de <ContractsProvider>.')
  return services
}
