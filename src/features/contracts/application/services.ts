import type { ContractUseCases } from './contract-use-cases'
import type { TemplateUseCases } from './template-use-cases'

/** Tudo que a apresentação usa da feature. A raiz de composição (src/app) entrega isto pronto. */
export interface ContractsServices {
  readonly contracts: ContractUseCases
  readonly templates: TemplateUseCases
}
