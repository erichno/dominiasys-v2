/**
 * Dados das partes (cliente e empresa) como as propostas e os contratos os usam, e a conversão deles em
 * valores das variáveis `{{cliente_*}}` e `{{empresa_*}}`. Fica no kernel porque as duas features precisam
 * escrever endereço, documento e representante do mesmo jeito.
 */
import { formatDocument, formatZip } from './document'

export interface ClientSnapshot {
  readonly id: string
  readonly name: string
  readonly kind: 'empresa' | 'pessoa'
  /** Só dígitos (CNPJ ou CPF), ou vazio. */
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
  readonly contact: { name: string; role: string; email: string; phone: string } | null
}

export interface CompanySnapshot {
  readonly legalName: string
  readonly document: string
  readonly street: string
  readonly streetNumber: string
  readonly complement: string
  readonly district: string
  readonly zip: string
  readonly city: string
  readonly state: string
  readonly phone: string
  readonly email: string
  readonly repName: string
  readonly repDocument: string
  readonly repRole: string
  readonly pixKey: string
  readonly bank: string
  readonly beneficiary: string
  readonly municipalRegistration: string
  readonly cnae: string
  readonly serviceCode: string
  readonly serviceDescription: string
}

interface AddressParts {
  readonly street: string
  readonly streetNumber: string
  readonly complement: string
  readonly district: string
  readonly zip: string
  readonly city: string
  readonly state: string
}

/** "Rua X, nº 249, Centro, CEP 12242-100, São José dos Campos/SP". Sem logradouro, vazio (vira "preencher"). */
export function formatAddress(a: AddressParts): string {
  if (a.street.trim() === '') return ''
  return [
    a.streetNumber ? `${a.street}, nº ${a.streetNumber}` : a.street,
    a.complement,
    a.district,
    a.zip ? `CEP ${formatZip(a.zip)}` : '',
    [a.city, a.state].filter(Boolean).join('/'),
  ]
    .filter((part) => part.trim() !== '')
    .join(', ')
}

export const documentKind = (digits: string): string =>
  digits.length === 11 ? 'CPF' : digits.length === 14 ? 'CNPJ' : ''

export function clientValues(client: ClientSnapshot): Record<string, string> {
  return {
    cliente_nome: client.name,
    cliente_documento: formatDocument(client.document),
    cliente_tipo_documento: documentKind(client.document),
    cliente_email: client.email,
    cliente_telefone: client.phone,
    cliente_endereco: formatAddress(client),
    cliente_cidade: [client.city, client.state].filter(Boolean).join('/'),
    cliente_representante_nome: client.repName,
    cliente_representante_cpf: formatDocument(client.repDocument),
    cliente_representante_cargo: client.repRole,
    contato_nome: client.contact?.name ?? '',
    contato_cargo: client.contact?.role ?? '',
    contato_email: client.contact?.email ?? '',
  }
}

/** CNAE de 7 dígitos no formato oficial (6204000 → 6204-0/00). */
export const formatCnae = (cnae: string) =>
  /^\d{7}$/.test(cnae) ? `${cnae.slice(0, 4)}-${cnae.slice(4, 5)}/${cnae.slice(5)}` : cnae

export function companyValues(company: CompanySnapshot): Record<string, string> {
  return {
    empresa_razao_social: company.legalName,
    empresa_cnpj: formatDocument(company.document),
    empresa_endereco: formatAddress(company),
    empresa_cidade: [company.city, company.state].filter(Boolean).join('/'),
    empresa_telefone: company.phone,
    empresa_email: company.email,
    empresa_representante_nome: company.repName,
    empresa_representante_cpf: formatDocument(company.repDocument),
    empresa_representante_cargo: company.repRole,
    empresa_pix: company.pixKey,
    empresa_banco: company.bank,
    empresa_favorecido: company.beneficiary,
    empresa_inscricao_municipal: company.municipalRegistration,
    empresa_cnae: formatCnae(company.cnae),
    empresa_servico: [company.serviceCode, company.serviceDescription].filter(Boolean).join(' – '),
  }
}

/**
 * Linhas do banco (`contract_client`/`proposal_client`/`company_for_documents`) → snapshots. O JSON vem do
 * servidor, mas só se confia no que dá para conferir: texto vira texto, ausente vira vazio.
 */
const str = (value: unknown): string => (typeof value === 'string' ? value : '')

export function clientFromJson(json: Record<string, unknown>): ClientSnapshot {
  const contact = json.contact as Record<string, unknown> | null | undefined
  return {
    id: str(json.id),
    name: str(json.name),
    kind: json.kind === 'pessoa' ? 'pessoa' : 'empresa',
    document: str(json.document),
    email: str(json.email),
    phone: str(json.phone),
    street: str(json.street),
    streetNumber: str(json.number),
    complement: str(json.complement),
    district: str(json.district),
    zip: str(json.zip),
    city: str(json.city),
    state: str(json.state),
    repName: str(json.rep_name),
    repDocument: str(json.rep_document),
    repRole: str(json.rep_role),
    contact: contact
      ? {
          name: str(contact.name),
          role: str(contact.role),
          email: str(contact.email),
          phone: str(contact.phone),
        }
      : null,
  }
}

export function companyFromJson(json: Record<string, unknown>): CompanySnapshot {
  return {
    legalName: str(json.legal_name),
    document: str(json.document),
    street: str(json.street),
    streetNumber: str(json.number),
    complement: str(json.complement),
    district: str(json.district),
    zip: str(json.zip),
    city: str(json.city),
    state: str(json.state),
    phone: str(json.phone),
    email: str(json.email),
    repName: str(json.rep_name),
    repDocument: str(json.rep_document),
    repRole: str(json.rep_role),
    pixKey: str(json.pix_key),
    bank: str(json.bank),
    beneficiary: str(json.beneficiary),
    municipalRegistration: str(json.municipal_registration),
    cnae: str(json.cnae),
    serviceCode: str(json.service_code),
    serviceDescription: str(json.service_description),
  }
}

export const EMPTY_COMPANY_SNAPSHOT: CompanySnapshot = companyFromJson({})
