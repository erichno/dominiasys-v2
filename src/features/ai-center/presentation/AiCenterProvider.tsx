import type { ReactNode } from 'react'
import { AiCenterContext } from './ai-center-context'
import type { AiCenterServices } from '../application/services'

/**
 * Entrega a Central de IA às telas — a de configuração e qualquer outra que queira saber se a IA
 * atende um uso (`useAiAvailable`). A raiz de composição (src/app) fornece os `services`.
 */
export function AiCenterProvider({
  services,
  children,
}: {
  services: AiCenterServices
  children: ReactNode
}) {
  return <AiCenterContext.Provider value={services}>{children}</AiCenterContext.Provider>
}
