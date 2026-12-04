import { createContext, useContext } from 'react'
import type { CompanyServices } from '../application/services'

export const CompanyContext = createContext<CompanyServices | undefined>(undefined)

export function useCompany(): CompanyServices {
  const services = useContext(CompanyContext)
  if (!services) throw new Error('useCompany deve ser usado dentro de <CompanyProvider>.')
  return services
}
