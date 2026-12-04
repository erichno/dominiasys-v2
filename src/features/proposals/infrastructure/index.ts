import { createProposalUseCases } from '../application/proposal-use-cases'
import type { ProposalsServices } from '../application/services'
import { createTemplateUseCases } from '../application/template-use-cases'
import { SupabaseProposalRepository } from './supabase-proposal-repository'
import { SupabaseTemplateRepository } from './supabase-template-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso das propostas sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseProposals(client: SupabaseClient): ProposalsServices {
  const repository = new SupabaseProposalRepository(client)
  const templates = new SupabaseTemplateRepository(client)
  return {
    proposals: createProposalUseCases({
      proposals: repository,
      clients: repository,
      templates,
      sources: repository,
    }),
    templates: createTemplateUseCases({ templates }),
  }
}
