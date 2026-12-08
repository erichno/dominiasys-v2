import type { CompanyProfile } from '../domain/company'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída do perfil da empresa (linha única). O adaptador (Supabase) vive em infrastructure. */
export interface CompanyRepository {
  get(): Promise<Result<CompanyProfile>>
  save(profile: CompanyProfile): Promise<Result<void>>
}
