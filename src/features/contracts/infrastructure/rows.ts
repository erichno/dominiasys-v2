import {
  CONTRACT_STATUSES,
  type ClientOption,
  type Contract,
  type ContractDraft,
  type ContractStatus,
  type ContractTemplate,
  type ContractTemplateDraft,
} from '../domain/contract'
import type { ClientSnapshot, ProposalOption, ProposalSnapshot, SourceItem } from '../domain/source'
import type { NewContract } from '../application/ports'

// Linhas como o banco as devolve (snake_case) e a conversão para o modelo do domínio.

export interface ContractRow {
  id: string
  number: number
  client_id: string
  proposal_id: string | null
  template_id: string | null
  title: string
  body: string
  status: string
  value_cents: number
  monthly_cents: number
  starts_on: string | null
  ends_on: string | null
  sent_at: string | null
  signed_on: string | null
  signed_by: string
  cancel_reason: string
  created_at: string
}

export interface TemplateRow {
  id: string
  name: string
  description: string
  body: string
  is_active: boolean
  updated_at: string
}

export const CONTRACT_COLUMNS =
  'id, number, client_id, proposal_id, template_id, title, body, status, value_cents, monthly_cents, starts_on, ends_on, sent_at, signed_on, signed_by, cancel_reason, created_at'
export const TEMPLATE_COLUMNS = 'id, name, description, body, is_active, updated_at'

const status = (value: string): ContractStatus =>
  (CONTRACT_STATUSES as readonly string[]).includes(value) ? (value as ContractStatus) : 'rascunho'

export const toContract = (row: ContractRow): Contract => ({
  id: row.id,
  number: row.number,
  clientId: row.client_id,
  proposalId: row.proposal_id,
  templateId: row.template_id,
  title: row.title,
  body: row.body,
  status: status(row.status),
  valueCents: row.value_cents,
  monthlyCents: row.monthly_cents,
  startsOn: row.starts_on ?? '',
  endsOn: row.ends_on ?? '',
  sentAt: row.sent_at,
  signedOn: row.signed_on ?? '',
  signedBy: row.signed_by,
  cancelReason: row.cancel_reason,
  createdAt: row.created_at,
})

export const toTemplate = (row: TemplateRow): ContractTemplate => ({
  id: row.id,
  name: row.name,
  description: row.description,
  body: row.body,
  active: row.is_active,
  updatedAt: row.updated_at,
})

/** Data vazia vira NULL no banco. */
const orNull = (value: string) => (value === '' ? null : value)

export const toDraftRow = (draft: ContractDraft) => ({
  client_id: draft.clientId,
  title: draft.title,
  body: draft.body,
  value_cents: draft.valueCents,
  monthly_cents: draft.monthlyCents,
  starts_on: orNull(draft.startsOn),
  ends_on: orNull(draft.endsOn),
})

export const toNewRow = (input: NewContract) => ({
  ...toDraftRow(input),
  proposal_id: input.proposalId,
  template_id: input.templateId,
})

export const toTemplateRow = (draft: ContractTemplateDraft) => ({
  name: draft.name,
  description: draft.description,
  body: draft.body,
  is_active: draft.active,
})

// Respostas das funções de leitura (client_options, contract_sources, contract_source, contract_client).

export interface ClientOptionRow {
  id: string
  name: string
  is_archived: boolean
}

export interface ProposalOptionRow {
  id: string
  number: number
  title: string
  client_id: string
  client_name: string
  decided_at: string | null
}

interface ClientSnapshotJson {
  id: string
  name: string
  kind: string
  document: string | null
  email: string | null
  phone: string | null
  city: string
  state: string
  contact: { name: string; role: string; email: string | null; phone: string | null } | null
}

export interface ProposalSourceJson {
  proposal: {
    id: string
    number: number
    title: string
    summary: string
    delivery_notes: string
    payment_terms: string
    valid_until: string | null
    discount_cents: number
  }
  items: {
    line: string
    billing: string
    title: string
    description: string
    quantity: number | string
    unit_cents: number
  }[]
  client: ClientSnapshotJson
}

export const toClientOption = (row: ClientOptionRow): ClientOption => ({
  id: row.id,
  name: row.name,
  archived: row.is_archived,
})

export const toProposalOption = (row: ProposalOptionRow): ProposalOption => ({
  id: row.id,
  number: row.number,
  title: row.title,
  clientId: row.client_id,
  clientName: row.client_name,
  decidedAt: row.decided_at,
})

export const toClientSnapshot = (json: ClientSnapshotJson): ClientSnapshot => ({
  id: json.id,
  name: json.name,
  kind: json.kind === 'pessoa' ? 'pessoa' : 'empresa',
  document: json.document ?? '',
  email: json.email ?? '',
  phone: json.phone ?? '',
  city: json.city,
  state: json.state,
  contact: json.contact
    ? {
        name: json.contact.name,
        role: json.contact.role,
        email: json.contact.email ?? '',
        phone: json.contact.phone ?? '',
      }
    : null,
})

export const toProposalSnapshot = (json: ProposalSourceJson): ProposalSnapshot => ({
  id: json.proposal.id,
  number: json.proposal.number,
  title: json.proposal.title,
  summary: json.proposal.summary,
  deliveryNotes: json.proposal.delivery_notes,
  paymentTerms: json.proposal.payment_terms,
  validUntil: json.proposal.valid_until ?? '',
  discountCents: json.proposal.discount_cents,
  items: json.items.map((item): SourceItem => ({
    line: item.line,
    billing: item.billing === 'mensal' || item.billing === 'hora' ? item.billing : 'unico',
    title: item.title,
    description: item.description,
    quantity: Number(item.quantity),
    unitCents: item.unit_cents,
  })),
  client: toClientSnapshot(json.client),
})

export type { ClientSnapshotJson }
