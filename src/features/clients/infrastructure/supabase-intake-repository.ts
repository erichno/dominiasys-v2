import type { IntakeQueue, IntakeSubmitter } from '../application/ports'
import type { ContactRequestDraft } from '../domain/contact-request'
import { INTAKE_STATUSES, type Intake, type IntakeDraft, type IntakeStatus } from '../domain/intake'
import { fromQuery, readAll, toAppError } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { err, ok, okVoid, type Result } from '@/shared/kernel/result'

interface IntakeRow {
  id: string
  status: string
  source: string
  interest: string
  kind: string
  name: string
  document: string
  email: string
  phone: string
  address_street: string
  address_number: string
  address_complement: string
  address_district: string
  zip: string
  city: string
  state: string
  rep_name: string
  rep_document: string
  rep_role: string
  contact_name: string
  contact_role: string
  contact_email: string
  contact_phone: string
  message: string
  submitted_at: string
  client_id: string | null
  discard_reason: string
}

const COLUMNS =
  'id, status, source, interest, kind, name, document, email, phone, address_street, address_number, address_complement, address_district, zip, city, state, rep_name, rep_document, rep_role, contact_name, contact_role, contact_email, contact_phone, message, submitted_at, client_id, discard_reason'

const toIntake = (row: IntakeRow): Intake => ({
  id: row.id,
  status: (INTAKE_STATUSES as readonly string[]).includes(row.status)
    ? (row.status as IntakeStatus)
    : 'pendente',
  source: row.source === 'site' ? 'site' : 'ficha',
  interest: row.interest,
  kind: row.kind === 'pessoa' ? 'pessoa' : 'empresa',
  name: row.name,
  document: row.document,
  email: row.email,
  phone: row.phone,
  street: row.address_street,
  streetNumber: row.address_number,
  complement: row.address_complement,
  district: row.address_district,
  zip: row.zip,
  city: row.city,
  state: row.state,
  repName: row.rep_name,
  repDocument: row.rep_document,
  repRole: row.rep_role,
  contactName: row.contact_name,
  contactRole: row.contact_role,
  contactEmail: row.contact_email,
  contactPhone: row.contact_phone,
  message: row.message,
  submittedAt: row.submitted_at,
  clientId: row.client_id,
  discardReason: row.discard_reason,
})

/** Corpo do envio público: chaves da função `submit_client_intake` (não há acesso direto à tabela). */
const toPayload = (draft: IntakeDraft) => ({
  kind: draft.kind,
  name: draft.name,
  document: draft.document,
  email: draft.email,
  phone: draft.phone,
  street: draft.street,
  number: draft.streetNumber,
  complement: draft.complement,
  district: draft.district,
  zip: draft.zip,
  city: draft.city,
  state: draft.state,
  rep_name: draft.repName,
  rep_document: draft.repDocument,
  rep_role: draft.repRole,
  contact_name: draft.contactName,
  contact_role: draft.contactRole,
  contact_email: draft.contactEmail,
  contact_phone: draft.contactPhone,
  message: draft.message,
})

export class SupabaseIntakeRepository implements IntakeSubmitter, IntakeQueue {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async submit(draft: IntakeDraft, honeypot: string): Promise<Result<void>> {
    const { error } = await this.client.rpc('submit_client_intake', {
      p: toPayload(draft),
      p_website: honeypot,
    })
    return error ? err(toAppError(error)) : okVoid
  }

  async submitContact(draft: ContactRequestDraft, honeypot: string): Promise<Result<void>> {
    const { error } = await this.client.rpc('submit_site_contact', {
      p: {
        name: draft.name,
        company: draft.company,
        email: draft.email,
        phone: draft.phone,
        interest: draft.interest,
        message: draft.message,
      },
      p_website: honeypot,
    })
    return error ? err(toAppError(error)) : okVoid
  }

  async list(): Promise<Result<Intake[]>> {
    const rows = await readAll<IntakeRow>((from, to) =>
      this.client
        .from('client_intakes')
        .select(COLUMNS)
        .order('submitted_at', { ascending: false })
        .order('id')
        .range(from, to),
    )
    return rows.ok ? ok(rows.value.map(toIntake)) : rows
  }

  async convert(id: string): Promise<Result<string>> {
    const created = fromQuery(await this.client.rpc('intake_convert', { p_id: id }))
    return created.ok ? ok(String(created.value)) : created
  }

  async discard(id: string, reason: string): Promise<Result<void>> {
    const { error } = await this.client.rpc('intake_discard', { p_id: id, p_reason: reason })
    return error ? err(toAppError(error)) : okVoid
  }
}
