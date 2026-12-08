import { createContext, useContext } from 'react'
import type { TemplateAssistantServices } from '../application/services'

export const TemplateAssistantContext = createContext<TemplateAssistantServices | undefined>(undefined)

export function useTemplateAssistant(): TemplateAssistantServices {
  const services = useContext(TemplateAssistantContext)
  if (!services) throw new Error('useTemplateAssistant deve ser usado dentro de <TemplateAssistantProvider>.')
  return services
}
