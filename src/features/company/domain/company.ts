/** Dados da própria empresa (Domínia). Viram variáveis `{{empresa_*}}` de propostas e contratos. */
export interface CompanyProfile {
  readonly legalName: string
  /** CNPJ, só dígitos (ou vazio). */
  readonly document: string
  readonly street: string
  readonly streetNumber: string
  readonly complement: string
  readonly district: string
  /** CEP, só dígitos (ou vazio). */
  readonly zip: string
  readonly city: string
  readonly state: string
  readonly phone: string
  readonly email: string
  /** Quem assina pela empresa. CPF só dígitos. */
  readonly repName: string
  readonly repDocument: string
  readonly repRole: string
  /** Para onde o cliente paga. */
  readonly pixKey: string
  readonly bank: string
  readonly beneficiary: string
  /** Dados fiscais da NFS-e: inscrição municipal, CNAE (7 dígitos) e o serviço (código e descrição da lista). */
  readonly municipalRegistration: string
  readonly cnae: string
  readonly serviceCode: string
  readonly serviceDescription: string
}

export const EMPTY_COMPANY: CompanyProfile = {
  legalName: '',
  document: '',
  street: '',
  streetNumber: '',
  complement: '',
  district: '',
  zip: '',
  city: '',
  state: '',
  phone: '',
  email: '',
  repName: '',
  repDocument: '',
  repRole: '',
  pixKey: '',
  bank: '',
  beneficiary: '',
  municipalRegistration: '',
  cnae: '',
  serviceCode: '',
  serviceDescription: '',
}
