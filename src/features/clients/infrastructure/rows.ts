import {
  CLIENT_KINDS,
  CLIENT_STAGES,
  type Client,
  type ClientContact,
  type ClientDraft,
  type ClientKind,
  type ClientStage,
  type ContactDraft,
} from '../domain/client'

// Linhas como o banco as devolve (snake_case) e a conversão para o modelo do domínio.

export interface ClientRow {
  id: string
  kind: string
  name: string
  document: string | null
  email: string | null
  phone: string | null
  website: string | null
  segment: string
  stage: string
  city: string
  state: string
  address_street: string
  address_number: string
  address_complement: string
  address_district: string
  zip: string
  rep_name: string
  rep_document: string
  rep_role: string
  notes: string
  is_archived: boolean
  created_at: string
}

export interface ContactRow {
  id: string
  client_id: string
  name: string
  role: string
  email: string | null
  phone: string | null
  is_primary: boolean
}

export const CLIENT_COLUMNS =
  'id, kind, name, document, email, phone, website, segment, stage, city, state, address_street, address_number, address_complement, address_district, zip, rep_name, rep_document, rep_role, notes, is_archived, created_at'
export const CONTACT_COLUMNS = 'id, client_id, name, role, email, phone, is_primary'

const pick = <T extends string>(allowed: readonly T[], value: string, fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback

export const toClient = (row: ClientRow): Client => ({
  id: row.id,
  kind: pick<ClientKind>(CLIENT_KINDS, row.kind, 'empresa'),
  name: row.name,
  document: row.document ?? '',
  email: row.email ?? '',
  phone: row.phone ?? '',
  website: row.website ?? '',
  segment: row.segment,
  stage: pick<ClientStage>(CLIENT_STAGES, row.stage, 'lead'),
  city: row.city,
  state: row.state,
  street: row.address_street,
  streetNumber: row.address_number,
  complement: row.address_complement,
  district: row.address_district,
  zip: row.zip,
  repName: row.rep_name,
  repDocument: row.rep_document,
  repRole: row.rep_role,
  notes: row.notes,
  archived: row.is_archived,
  createdAt: row.created_at,
})

export const toContact = (row: ContactRow): ClientContact => ({
  id: row.id,
  clientId: row.client_id,
  name: row.name,
  role: row.role,
  email: row.email ?? '',
  phone: row.phone ?? '',
  primary: row.is_primary,
})

/** Texto vazio vira NULL no banco (e-mail, telefone, site e documento são opcionais). */
const orNull = (value: string) => (value === '' ? null : value)

export const toClientRow = (draft: ClientDraft) => ({
  kind: draft.kind,
  name: draft.name,
  document: orNull(draft.document),
  email: orNull(draft.email),
  phone: orNull(draft.phone),
  website: orNull(draft.website),
  segment: draft.segment,
  stage: draft.stage,
  city: draft.city,
  state: draft.state,
  address_street: draft.street,
  address_number: draft.streetNumber,
  address_complement: draft.complement,
  address_district: draft.district,
  zip: draft.zip,
  rep_name: draft.repName,
  rep_document: draft.repDocument,
  rep_role: draft.repRole,
  notes: draft.notes,
})

export const toContactRow = (draft: ContactDraft) => ({
  name: draft.name,
  role: draft.role,
  email: orNull(draft.email),
  phone: orNull(draft.phone),
  is_primary: draft.primary,
})
