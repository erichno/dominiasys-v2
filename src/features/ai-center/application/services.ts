import type {
  AiConsumptionUseCases,
  AiPriceUseCases,
  AiPromptUseCases,
  AiTranscriptionUseCases,
} from './ai-console-use-cases'
import type { AiAvailabilityUseCases, AiCenterUseCases } from './ai-center-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface AiCenterServices {
  /** Configuração (só superadmin): provedores, chaves, modelos de cada uso. */
  readonly center: AiCenterUseCases
  readonly prompts: AiPromptUseCases
  readonly prices: AiPriceUseCases
  readonly consumption: AiConsumptionUseCases
  /** Para toda a aplicação: a IA atende este uso? */
  readonly availability: AiAvailabilityUseCases
  /** Para toda a aplicação: fala → texto. */
  readonly transcription: AiTranscriptionUseCases
}
