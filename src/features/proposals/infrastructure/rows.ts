import {
  BILLINGS,
  BUSINESS_LINES,
  PROPOSAL_STATUSES,
  type Billing,
  type BusinessLine,
  type ClientOption,
  type Proposal,
  type ProposalDraft,
  type ProposalItem,
  type ProposalStatus,
} from '../domain/proposal'

// Linhas como o banco as devolve (snake_case) e a conversão para o modelo do domínio.

export interface ItemRow {
  line: string
  billing: string
  title: string
  description: string
  quantity: number | string
  unit_cents: number
  position: number
}

export interface ProposalRow {
  id: string
  number: number
  client_id: string
  title: string
  status: string
  summary: string
  delivery_notes: string
  payment_terms: string
  valid_until: string | null
  discount_cents: number
  sent_at: string | null
  decided_at: string | null
  decision_note: string
  created_at: string
  proposal_items: ItemRow[]
}

export interface ClientOptionRow {
  id: string
  name: string
  is_archived: boolean
}

export const PROPOSAL_COLUMNS =
  'id, number, client_id, title, status, summary, delivery_notes, payment_terms, valid_until, discount_cents, ' +
  'sent_at, decided_at, decision_note, created_at, proposal_items(line, billing, title, description, quantity, unit_cents, position)'

const pick = <T extends string>(allowed: readonly T[], value: string, fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback

const toItem = (row: ItemRow): ProposalItem => ({
  line: pick<BusinessLine>(BUSINESS_LINES, row.line, 'solutions'),
  billing: pick<Billing>(BILLINGS, row.billing, 'unico'),
  title: row.title,
  description: row.description,
  quantity: Number(row.quantity),
  unitCents: row.unit_cents,
})

export const toProposal = (row: ProposalRow): Proposal => ({
  id: row.id,
  number: row.number,
  clientId: row.client_id,
  title: row.title,
  status: pick<ProposalStatus>(PROPOSAL_STATUSES, row.status, 'rascunho'),
  summary: row.summary,
  deliveryNotes: row.delivery_notes,
  paymentTerms: row.payment_terms,
  validUntil: row.valid_until ?? '',
  discountCents: row.discount_cents,
  items: [...row.proposal_items].sort((a, b) => a.position - b.position).map(toItem),
  sentAt: row.sent_at,
  decidedAt: row.decided_at,
  decisionNote: row.decision_note,
  createdAt: row.created_at,
})

export const toClientOption = (row: ClientOptionRow): ClientOption => ({
  id: row.id,
  name: row.name,
  archived: row.is_archived,
})

/** Argumentos da função `proposal_save` (cabeçalho e itens vão juntos, numa transação só). */
export const toSaveFields = (draft: ProposalDraft) => ({
  client_id: draft.clientId,
  title: draft.title,
  summary: draft.summary,
  delivery_notes: draft.deliveryNotes,
  payment_terms: draft.paymentTerms,
  valid_until: draft.validUntil,
  discount_cents: draft.discountCents,
})

export const toSaveItems = (items: readonly ProposalItem[]) =>
  items.map((item) => ({
    line: item.line,
    billing: item.billing,
    title: item.title,
    description: item.description,
    quantity: item.quantity,
    unit_cents: item.unitCents,
  }))
