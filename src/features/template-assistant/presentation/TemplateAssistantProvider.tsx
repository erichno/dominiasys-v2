import type { ReactNode } from 'react'
import { TemplateAssistantContext } from './template-assistant-context'
import type { TemplateAssistantServices } from '../application/services'

/** Entrega o assistente de modelos às telas de modelos de contrato e de proposta. */
export function TemplateAssistantProvider({
  services,
  children,
}: {
  services: TemplateAssistantServices
  children: ReactNode
}) {
  return <TemplateAssistantContext.Provider value={services}>{children}</TemplateAssistantContext.Provider>
}
