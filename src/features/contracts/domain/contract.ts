export const CONTRACT_STATUSES = ['rascunho', 'enviado', 'assinado', 'cancelado'] as const
export type ContractStatus = (typeof CONTRACT_STATUSES)[number]
export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  rascunho: 'Rascunho',
  enviado: 'Enviado para assinatura',
  assinado: 'Assinado',
  cancelado: 'Cancelado',
}

/** O que se edita num contrato em rascunho. Valores em centavos; datas "YYYY-MM-DD" ou vazio. */
export interface ContractDraft {
  readonly clientId: string
  readonly title: string
  /** Texto final do contrato (já com as variáveis preenchidas). */
  readonly body: string
  readonly valueCents: number
  readonly monthlyCents: number
  readonly startsOn: string
  readonly endsOn: string
}

export interface Contract extends ContractDraft {
  readonly id: string
  readonly number: number
  readonly proposalId: string | null
  readonly templateId: string | null
  readonly status: ContractStatus
  readonly sentAt: string | null
  readonly signedOn: string
  readonly signedBy: string
  readonly cancelReason: string
  readonly createdAt: string
}

export interface ContractTemplateDraft {
  readonly name: string
  readonly description: string
  readonly body: string
  readonly active: boolean
}

export interface ContractTemplate extends ContractTemplateDraft {
  readonly id: string
  readonly updatedAt: string
}

/** Cliente como os contratos o enxergam: só o necessário para escolher e exibir. */
export interface ClientOption {
  readonly id: string
  readonly name: string
  readonly archived: boolean
}

/** 3 → "CONT-0003". */
export const formatContractNumber = (number: number): string => `CONT-${String(number).padStart(4, '0')}`

export const toContractDraft = (contract: Contract): ContractDraft => ({
  clientId: contract.clientId,
  title: contract.title,
  body: contract.body,
  valueCents: contract.valueCents,
  monthlyCents: contract.monthlyCents,
  startsOn: contract.startsOn,
  endsOn: contract.endsOn,
})

export const toTemplateDraft = (template: ContractTemplate): ContractTemplateDraft => ({
  name: template.name,
  description: template.description,
  body: template.body,
  active: template.active,
})
