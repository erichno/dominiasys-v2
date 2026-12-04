import { createContractUseCases } from '../application/contract-use-cases'
import type { ContractsServices } from '../application/services'
import { createTemplateUseCases } from '../application/template-use-cases'
import { SupabaseContractRepository } from './supabase-contract-repository'
import { SupabaseContractSources } from './supabase-contract-sources'
import { SupabaseTemplateRepository } from './supabase-template-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso dos contratos sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseContracts(client: SupabaseClient): ContractsServices {
  const templates = new SupabaseTemplateRepository(client)
  return {
    contracts: createContractUseCases({
      contracts: new SupabaseContractRepository(client),
      templates,
      sources: new SupabaseContractSources(client),
    }),
    templates: createTemplateUseCases({ templates }),
  }
}
