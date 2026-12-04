export const CLIENT_KINDS = ['empresa', 'pessoa'] as const
export type ClientKind = (typeof CLIENT_KINDS)[number]
export const CLIENT_KIND_LABELS: Record<ClientKind, string> = { empresa: 'Empresa', pessoa: 'Pessoa física' }

export const CLIENT_STAGES = ['lead', 'ativo', 'inativo'] as const
export type ClientStage = (typeof CLIENT_STAGES)[number]
export const CLIENT_STAGE_LABELS: Record<ClientStage, string> = {
  lead: 'Lead',
  ativo: 'Cliente ativo',
  inativo: 'Inativo',
}

/** Campos opcionais vazios são `''` (nunca null): a tela e as regras tratam tudo como texto. */
export interface ClientDraft {
  readonly kind: ClientKind
  readonly name: string
  /** CNPJ ou CPF, só dígitos (ou vazio). */
  readonly document: string
  readonly email: string
  readonly phone: string
  readonly website: string
  readonly segment: string
  readonly stage: ClientStage
  readonly city: string
  /** UF em maiúsculas (ou vazio). */
  readonly state: string
  /** Endereço completo (o contrato precisa dele). */
  readonly street: string
  readonly streetNumber: string
  readonly complement: string
  readonly district: string
  /** CEP, só dígitos (8) ou vazio. */
  readonly zip: string
  /** Representante legal (quem assina pela empresa). CPF só dígitos. */
  readonly repName: string
  readonly repDocument: string
  readonly repRole: string
  readonly notes: string
}

export interface Client extends ClientDraft {
  readonly id: string
  readonly archived: boolean
  readonly createdAt: string
}

export const EMPTY_CLIENT_DRAFT: ClientDraft = {
  kind: 'empresa',
  name: '',
  document: '',
  email: '',
  phone: '',
  website: '',
  segment: '',
  stage: 'lead',
  city: '',
  state: '',
  street: '',
  streetNumber: '',
  complement: '',
  district: '',
  zip: '',
  repName: '',
  repDocument: '',
  repRole: '',
  notes: '',
}

export interface ContactDraft {
  readonly name: string
  readonly role: string
  readonly email: string
  readonly phone: string
  readonly primary: boolean
}

export interface ClientContact extends ContactDraft {
  readonly id: string
  readonly clientId: string
}

export const EMPTY_CONTACT_DRAFT: ContactDraft = { name: '', role: '', email: '', phone: '', primary: false }

export interface ClientDetail {
  readonly client: Client
  readonly contacts: readonly ClientContact[]
}

export const toDraft = (client: Client): ClientDraft => ({
  kind: client.kind,
  name: client.name,
  document: client.document,
  email: client.email,
  phone: client.phone,
  website: client.website,
  segment: client.segment,
  stage: client.stage,
  city: client.city,
  state: client.state,
  street: client.street,
  streetNumber: client.streetNumber,
  complement: client.complement,
  district: client.district,
  zip: client.zip,
  repName: client.repName,
  repDocument: client.repDocument,
  repRole: client.repRole,
  notes: client.notes,
})
