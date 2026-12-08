import type { TemplateAssistantUseCases } from './template-assistant-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface TemplateAssistantServices {
  readonly assistant: TemplateAssistantUseCases
}
