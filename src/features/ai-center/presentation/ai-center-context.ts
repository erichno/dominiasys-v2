import { createContext, useContext } from 'react'
import type { AiCenterServices } from '../application/services'

export const AiCenterContext = createContext<AiCenterServices | undefined>(undefined)

export function useAiCenter(): AiCenterServices {
  const services = useContext(AiCenterContext)
  if (!services) throw new Error('useAiCenter deve ser usado dentro de <AiCenterProvider>.')
  return services
}
