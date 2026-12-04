import type { ProposalStatus } from './proposal'

/** Para onde cada situação pode ir (o banco aplica a mesma regra). */
export const NEXT_STATUSES: Record<ProposalStatus, readonly ProposalStatus[]> = {
  rascunho: ['enviada'],
  enviada: ['aprovada', 'recusada', 'rascunho'],
  aprovada: [],
  recusada: ['rascunho'],
}

export const canTransition = (from: ProposalStatus, to: ProposalStatus): boolean =>
  NEXT_STATUSES[from].includes(to)

/** Só o rascunho se edita; depois de enviada, a proposta é um documento. */
export const isEditable = (status: ProposalStatus): boolean => status === 'rascunho'

/** Vencida: tem validade, a validade passou e ainda aguarda decisão. Datas "YYYY-MM-DD" comparam como texto. */
export const isExpired = (status: ProposalStatus, validUntil: string, today: string): boolean =>
  (status === 'rascunho' || status === 'enviada') && validUntil !== '' && validUntil < today
