import type { AiAvailabilityUseCases, AiCenterUseCases } from './ai-center-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface AiCenterServices {
  /** Configuração (só superadmin). */
  readonly center: AiCenterUseCases
  /** Para toda a aplicação: a IA atende este uso? */
  readonly availability: AiAvailabilityUseCases
}
