/**
 * Dados de onde o contrato nasce. São "retratos" entregues pelo banco (funções `contract_source` e
 * `contract_client`): o contrato guarda o texto já preenchido e não depende mais da proposta depois.
 */
export interface ClientSnapshot {
  readonly id: string
  readonly name: string
  readonly kind: 'empresa' | 'pessoa'
  /** Só dígitos (CNPJ ou CPF), ou vazio. */
  readonly document: string
  readonly email: string
  readonly phone: string
  readonly city: string
  readonly state: string
  readonly contact: { name: string; role: string; email: string; phone: string } | null
}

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
