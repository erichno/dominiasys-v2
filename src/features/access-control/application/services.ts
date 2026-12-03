import type { AuthUseCases } from './auth-use-cases'
import type { TeamUseCases } from './team-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface AccessControlServices {
  readonly auth: AuthUseCases
  readonly team: TeamUseCases
}
