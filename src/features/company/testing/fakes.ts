// Adaptador EM MEMÓRIA da porta — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createCompanyUseCases } from '../application/company-use-cases'
import type { CompanyRepository } from '../application/ports'
import type { CompanyServices } from '../application/services'
import { EMPTY_COMPANY, type CompanyProfile } from '../domain/company'
import { ok, okVoid, type Result } from '@/shared/kernel/result'

export class InMemoryCompanyRepository implements CompanyRepository {
  profile: CompanyProfile

  constructor(profile: CompanyProfile = EMPTY_COMPANY) {
    this.profile = profile
  }

  get(): Promise<Result<CompanyProfile>> {
    return Promise.resolve(ok(this.profile))
  }

  save(profile: CompanyProfile): Promise<Result<void>> {
    this.profile = profile
    return Promise.resolve(okVoid)
  }
}

export function fakeCompanyServices(profile?: CompanyProfile): {
  services: CompanyServices
  repository: InMemoryCompanyRepository
} {
  const repository = new InMemoryCompanyRepository(profile)
  return { services: { company: createCompanyUseCases({ company: repository }) }, repository }
}
