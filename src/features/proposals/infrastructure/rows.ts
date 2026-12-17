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
  type ProposalStep,
} from '../domain/proposal'
import type { ProposalTemplate, ProposalTemplateDraft } from '../domain/template'

// Linhas como o banco as devolve (snake_case) e a conversão para o modelo do domínio.

export interface StepRow {
  title: string
  description: string
  billing: string
  quantity: number | string
  unit_cents: number
  position: number
}

export interface ItemRow {
  id: string
  alternative: boolean
  line: string
  billing: string
  title: string
  description: string
  quantity: number | string
  unit_cents: number
  position: number
  proposal_steps: StepRow[]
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
  body: string
  chosen_item_id: string | null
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
  'id, number, client_id, title, status, summary, delivery_notes, payment_terms, body, chosen_item_id, valid_until, ' +
  'discount_cents, sent_at, decided_at, decision_note, created_at, ' +
  // `!proposal_id`: proposals também aponta para proposal_items (chosen_item_id); sem isso o PostgREST responde 300.
  'proposal_items!proposal_id(id, line, billing, title, description, quantity, unit_cents, position, alternative, ' +
  'proposal_steps(title, description, billing, quantity, unit_cents, position))'

const pick = <T extends string>(allowed: readonly T[], value: string, fallback: T): T =>
  (allowed as readonly string[]).includes(value) ? (value as T) : fallback

const toStep = (row: StepRow): ProposalStep => ({
  title: row.title,
  description: row.description,
  billing: pick<Billing>(BILLINGS, row.billing, 'hora'),
  quantity: Number(row.quantity),
  unitCents: row.unit_cents,
})

const toItem = (row: ItemRow): ProposalItem => ({
  line: pick<BusinessLine>(BUSINESS_LINES, row.line, 'solutions'),
  billing: pick<Billing>(BILLINGS, row.billing, 'unico'),
  title: row.title,
  description: row.description,
  quantity: Number(row.quantity),
  unitCents: row.unit_cents,
  alternative: row.alternative,
  steps: [...(row.proposal_steps ?? [])].sort((a, b) => a.position - b.position).map(toStep),
})

const byPosition = (items: readonly ItemRow[]) => [...items].sort((a, b) => a.position - b.position)

/** Posição (no `items` ordenado) do plano escolhido, ou `null`. */
export const chosenPositionOf = (
  row: Pick<ProposalRow, 'chosen_item_id' | 'proposal_items'>,
): number | null => {
  if (!row.chosen_item_id) return null
  const index = byPosition(row.proposal_items).findIndex((item) => item.id === row.chosen_item_id)
  return index < 0 ? null : index
}

/** Id do item que está na posição pedida (para gravar a escolha do plano). */
export const itemIdAt = (items: readonly ItemRow[], position: number): string | null =>
  byPosition(items)[position]?.id ?? null

export const toProposal = (row: ProposalRow): Proposal => ({
  id: row.id,
  number: row.number,
  clientId: row.client_id,
  title: row.title,
  status: pick<ProposalStatus>(PROPOSAL_STATUSES, row.status, 'rascunho'),
  summary: row.summary,
  deliveryNotes: row.delivery_notes,
  paymentTerms: row.payment_terms,
  body: row.body,
  validUntil: row.valid_until ?? '',
  discountCents: row.discount_cents,
  items: byPosition(row.proposal_items).map(toItem),
  chosenPosition: chosenPositionOf(row),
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
  body: draft.body,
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
    alternative: item.alternative,
    steps: item.steps.map((step) => ({
      title: step.title,
      description: step.description,
      billing: step.billing,
      quantity: step.quantity,
      unit_cents: step.unitCents,
    })),
  }))

export interface TemplateRow {
  id: string
  name: string
  description: string
  body: string
  is_active: boolean
  updated_at: string
}

export const TEMPLATE_COLUMNS = 'id, name, description, body, is_active, updated_at'

export const toTemplate = (row: TemplateRow): ProposalTemplate => ({
  id: row.id,
  name: row.name,
  description: row.description,
  body: row.body,
  active: row.is_active,
  updatedAt: row.updated_at,
})

export const toTemplateRow = (draft: ProposalTemplateDraft) => ({
  name: draft.name,
  description: draft.description,
  body: draft.body,
  is_active: draft.active,
})
