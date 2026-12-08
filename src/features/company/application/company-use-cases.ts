import type { CompanyRepository } from './ports'
import type { CompanyProfile } from '../domain/company'
import { parseCompanyProfile } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface CompanyUseCases {
  get(): Promise<Result<CompanyProfile>>
  save(profile: CompanyProfile): Promise<Result<void>>
}

/** Casos de uso do perfil da empresa. Validam cedo; a decisão final (RLS) é do banco. */
export function createCompanyUseCases(deps: { company: CompanyRepository }): CompanyUseCases {
  const { company } = deps
  return {
    get: () => company.get(),
    async save(profile) {
      const parsed = parseCompanyProfile(profile)
      return parsed.ok ? company.save(parsed.value) : parsed
    },
  }
}
