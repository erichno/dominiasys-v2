import type { CompanyRepository } from '../application/ports'
import { EMPTY_COMPANY, type CompanyProfile } from '../domain/company'
import { fromQuery, fromWrite } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { ok, type Result } from '@/shared/kernel/result'

interface CompanyRow {
  legal_name: string
  document: string
  address_street: string
  address_number: string
  address_complement: string
  address_district: string
  zip: string
  city: string
  state: string
  phone: string
  email: string
  rep_name: string
  rep_document: string
  rep_role: string
  pix_key: string
  bank: string
  beneficiary: string
  municipal_registration: string
  cnae: string
  service_code: string
  service_description: string
}

const COLUMNS =
  'legal_name, document, address_street, address_number, address_complement, address_district, zip, city, state, phone, email, rep_name, rep_document, rep_role, pix_key, bank, beneficiary, municipal_registration, cnae, service_code, service_description'

const toProfile = (row: CompanyRow): CompanyProfile => ({
  legalName: row.legal_name,
  document: row.document,
  street: row.address_street,
  streetNumber: row.address_number,
  complement: row.address_complement,
  district: row.address_district,
  zip: row.zip,
  city: row.city,
  state: row.state,
  phone: row.phone,
  email: row.email,
  repName: row.rep_name,
  repDocument: row.rep_document,
  repRole: row.rep_role,
  pixKey: row.pix_key,
  bank: row.bank,
  beneficiary: row.beneficiary,
  municipalRegistration: row.municipal_registration,
  cnae: row.cnae,
  serviceCode: row.service_code,
  serviceDescription: row.service_description,
})

const toRow = (profile: CompanyProfile): CompanyRow => ({
  legal_name: profile.legalName,
  document: profile.document,
  address_street: profile.street,
  address_number: profile.streetNumber,
  address_complement: profile.complement,
  address_district: profile.district,
  zip: profile.zip,
  city: profile.city,
  state: profile.state,
  phone: profile.phone,
  email: profile.email,
  rep_name: profile.repName,
  rep_document: profile.repDocument,
  rep_role: profile.repRole,
  pix_key: profile.pixKey,
  bank: profile.bank,
  beneficiary: profile.beneficiary,
  municipal_registration: profile.municipalRegistration,
  cnae: profile.cnae,
  service_code: profile.serviceCode,
  service_description: profile.serviceDescription,
})

export class SupabaseCompanyRepository implements CompanyRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async get(): Promise<Result<CompanyProfile>> {
    const row = fromQuery(await this.client.from('company_profile').select(COLUMNS).maybeSingle<CompanyRow>())
    if (!row.ok) return row
    return ok(row.value ? toProfile(row.value) : EMPTY_COMPANY)
  }

  async save(profile: CompanyProfile): Promise<Result<void>> {
    // Linha única (id = true): o filtro existe só porque o PostgREST exige um para atualizar.
    return fromWrite(
      await this.client.from('company_profile').update(toRow(profile)).eq('id', true).select('id'),
    )
  }
}
