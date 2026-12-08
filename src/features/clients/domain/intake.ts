/**
 * Ficha cadastral enviada pelo próprio cliente, por um link público (sem login). Cai numa fila; a equipe
 * revisa e converte em cliente ou descarta.
 */
export interface IntakeDraft {
  readonly kind: 'empresa' | 'pessoa'
  readonly name: string
  /** CNPJ ou CPF, só dígitos. */
  readonly document: string
  readonly email: string
  readonly phone: string
  readonly street: string
  readonly streetNumber: string
  readonly complement: string
  readonly district: string
  readonly zip: string
  readonly city: string
  readonly state: string
  readonly repName: string
  readonly repDocument: string
  readonly repRole: string
  readonly contactName: string
  readonly contactRole: string
  readonly contactEmail: string
  readonly contactPhone: string
  /** Recado livre do cliente para a equipe. */
  readonly message: string
}

export const EMPTY_INTAKE_DRAFT: IntakeDraft = {
  kind: 'empresa',
  name: '',
  document: '',
  email: '',
  phone: '',
  street: '',
  streetNumber: '',
  complement: '',
  district: '',
  zip: '',
  city: '',
  state: '',
  repName: '',
  repDocument: '',
  repRole: '',
  contactName: '',
  contactRole: '',
  contactEmail: '',
  contactPhone: '',
  message: '',
}

export const INTAKE_STATUSES = ['pendente', 'convertida', 'descartada'] as const
export type IntakeStatus = (typeof INTAKE_STATUSES)[number]
export const INTAKE_STATUS_LABELS: Record<IntakeStatus, string> = {
  pendente: 'Pendente',
  convertida: 'Convertida em cliente',
  descartada: 'Descartada',
}

/** De onde veio: a ficha cadastral enviada pelo cliente ou o pedido de contato feito na página principal. */
export type IntakeSource = 'ficha' | 'site'

export interface Intake extends IntakeDraft {
  readonly id: string
  readonly source: IntakeSource
  /** Linha de negócio escolhida no pedido de contato do site (vazio se não escolheu ou se é ficha). */
  readonly interest: string
  readonly status: IntakeStatus
  readonly submittedAt: string
  /** Cliente criado a partir da ficha (quando convertida). */
  readonly clientId: string | null
  readonly discardReason: string
}

/** Caminho público da ficha. */
export const INTAKE_PATH = '/ficha-cadastral'
