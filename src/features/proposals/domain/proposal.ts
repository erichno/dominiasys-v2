/** Linhas de negócio da Domínia: cada item da proposta pertence a uma delas. */
export const BUSINESS_LINES = ['consulting', 'solutions', 'academy', 'products'] as const
export type BusinessLine = (typeof BUSINESS_LINES)[number]
export const BUSINESS_LINE_LABELS: Record<BusinessLine, string> = {
  consulting: 'Consulting',
  solutions: 'Solutions',
  academy: 'Academy',
  products: 'Products',
}

/** Como o item é cobrado: valor único, mensalidade recorrente ou por hora. */
export const BILLINGS = ['unico', 'mensal', 'hora'] as const
export type Billing = (typeof BILLINGS)[number]
export const BILLING_LABELS: Record<Billing, string> = {
  unico: 'Valor único',
  mensal: 'Mensal (recorrente)',
  hora: 'Por hora',
}
/** Rótulo da unidade, para "quantidade × valor unitário". */
export const BILLING_UNIT_LABELS: Record<Billing, string> = { unico: 'un.', mensal: 'meses', hora: 'horas' }

export const PROPOSAL_STATUSES = ['rascunho', 'enviada', 'aprovada', 'recusada'] as const
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number]
export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  rascunho: 'Rascunho',
  enviada: 'Enviada',
  aprovada: 'Aprovada',
  recusada: 'Recusada',
}

export interface ProposalItem {
  readonly line: BusinessLine
  readonly billing: Billing
  readonly title: string
  readonly description: string
  readonly quantity: number
  /** Valor unitário em centavos. */
  readonly unitCents: number
  /**
   * Plano alternativo: o cliente escolhe um entre os alternativos. Não entra na soma da proposta até ser
   * escolhido (ao aprovar).
   */
  readonly alternative: boolean
}

export interface ProposalDraft {
  readonly clientId: string
  readonly title: string
  /** Escopo e contexto, em texto livre. */
  readonly summary: string
  /** Prazo e forma de entrega. */
  readonly deliveryNotes: string
  readonly paymentTerms: string
  /**
   * Texto da proposta (condições, limites, contratação…), gerado de um modelo e editável. Usa a sintaxe do
   * kernel de modelos: `# ` título de seção, `- ` lista, `**negrito**`.
   */
  readonly body: string
  /** "YYYY-MM-DD" ou vazio (sem validade). */
  readonly validUntil: string
  readonly discountCents: number
  readonly items: readonly ProposalItem[]
}

export interface Proposal extends ProposalDraft {
  readonly id: string
  readonly number: number
  readonly status: ProposalStatus
  readonly sentAt: string | null
  readonly decidedAt: string | null
  readonly decisionNote: string
  /** Posição (em `items`) do plano alternativo que o cliente escolheu; `null` se não há ou não foi escolhido. */
  readonly chosenPosition: number | null
  readonly createdAt: string
}

/** Cliente como as propostas o enxergam: só o necessário para escolher e exibir. */
export interface ClientOption {
  readonly id: string
  readonly name: string
  readonly archived: boolean
}

export const EMPTY_PROPOSAL_DRAFT: ProposalDraft = {
  clientId: '',
  title: '',
  summary: '',
  deliveryNotes: '',
  paymentTerms: '',
  body: '',
  validUntil: '',
  discountCents: 0,
  items: [],
}

export const EMPTY_ITEM: ProposalItem = {
  line: 'solutions',
  billing: 'unico',
  title: '',
  description: '',
  quantity: 1,
  unitCents: 0,
  alternative: false,
}

/** 12 → "PROP-0012". */
export const formatProposalNumber = (number: number): string => `PROP-${String(number).padStart(4, '0')}`

export const toProposalDraft = (proposal: Proposal): ProposalDraft => ({
  clientId: proposal.clientId,
  title: proposal.title,
  summary: proposal.summary,
  deliveryNotes: proposal.deliveryNotes,
  paymentTerms: proposal.paymentTerms,
  body: proposal.body,
  validUntil: proposal.validUntil,
  discountCents: proposal.discountCents,
  items: proposal.items,
})
