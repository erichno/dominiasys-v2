import type { ContractStatus } from './contract'

/** Para onde cada situação pode ir (o banco aplica a mesma regra). */
export const NEXT_STATUSES: Record<ContractStatus, readonly ContractStatus[]> = {
  rascunho: ['enviado', 'cancelado'],
  enviado: ['assinado', 'rascunho', 'cancelado'],
  assinado: [],
  cancelado: [],
}

export const canTransition = (from: ContractStatus, to: ContractStatus): boolean =>
  NEXT_STATUSES[from].includes(to)

/** Só o rascunho se edita; depois de enviado, o texto fica congelado. */
export const isEditable = (status: ContractStatus): boolean => status === 'rascunho'
