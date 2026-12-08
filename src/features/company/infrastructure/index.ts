import { createCompanyUseCases } from '../application/company-use-cases'
import type { CompanyServices } from '../application/services'
import { SupabaseCompanyRepository } from './supabase-company-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso do perfil da empresa sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseCompany(client: SupabaseClient): CompanyServices {
  return { company: createCompanyUseCases({ company: new SupabaseCompanyRepository(client) }) }
}
