/**
 * Dados de onde o contrato nasce. São "retratos" entregues pelo banco (funções `contract_source`,
 * `contract_client` e `company_for_documents`): o contrato guarda o texto já preenchido e não depende mais da
 * proposta depois. Cliente e empresa são os retratos compartilhados do kernel.
 */
import type { ClientSnapshot } from '@/shared/kernel/party-values'

export type { ClientSnapshot }

export interface SourceItem {
  readonly line: string
  readonly billing: 'unico' | 'mensal' | 'hora'
  readonly title: string
  readonly description: string
  readonly quantity: number
  readonly unitCents: number
}

export interface ProposalSnapshot {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly summary: string
  readonly deliveryNotes: string
  readonly paymentTerms: string
  readonly validUntil: string
  readonly discountCents: number
  /** Itens que valem: com planos alternativos, só o plano escolhido (o banco já filtra). */
  readonly items: readonly SourceItem[]
  readonly client: ClientSnapshot
}

/** Proposta aprovada, ainda sem contrato (para escolher na lista). */
export interface ProposalOption {
  readonly id: string
  readonly number: number
  readonly title: string
  readonly clientId: string
  readonly clientName: string
  readonly decidedAt: string | null
}

const itemTotal = (item: SourceItem) => Math.round(item.quantity * item.unitCents)

/** Valores da proposta para o contrato: inicial (único + por hora, menos desconto) e mensal. */
export function proposalValues(proposal: Pick<ProposalSnapshot, 'items' | 'discountCents'>) {
  let upfront = 0
  let monthly = 0
  for (const item of proposal.items) {
    if (item.billing === 'mensal') monthly += itemTotal(item)
    else upfront += itemTotal(item)
  }
  const discount = Math.min(proposal.discountCents, upfront)
  return {
    upfrontCents: upfront,
    discountCents: discount,
    totalCents: upfront - discount,
    monthlyCents: monthly,
  }
}

export const itemTotalCents = itemTotal
