import { createContext, useContext } from 'react'
import type { ClientsServices } from '../application/services'

export const ClientsContext = createContext<ClientsServices | undefined>(undefined)

export function useClients(): ClientsServices {
  const services = useContext(ClientsContext)
  if (!services) throw new Error('useClients deve ser usado dentro de <ClientsProvider>.')
  return services
}
