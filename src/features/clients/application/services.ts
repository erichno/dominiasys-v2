import type { ClientUseCases } from './client-use-cases'
import type { IntakeUseCases } from './intake-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface ClientsServices {
  readonly clients: ClientUseCases
  readonly intake: IntakeUseCases
}
