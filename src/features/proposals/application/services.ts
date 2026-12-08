import type { ProposalUseCases } from './proposal-use-cases'
import type { TemplateUseCases } from './template-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface ProposalsServices {
  readonly proposals: ProposalUseCases
  readonly templates: TemplateUseCases
}
