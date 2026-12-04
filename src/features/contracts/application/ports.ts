import type {
  ClientOption,
  Contract,
  ContractDraft,
  ContractStatus,
  ContractTemplate,
  ContractTemplateDraft,
} from '../domain/contract'
import type { ClientSnapshot, ProposalOption, ProposalSnapshot } from '../domain/source'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import type { Result } from '@/shared/kernel/result'

export interface NewContract extends ContractDraft {
  readonly proposalId: string | null
  readonly templateId: string | null
}

/** Mudança de situação, com o que cada uma exige. */
export type StatusChange =
  | { readonly status: 'enviado' | 'rascunho' }
  | { readonly status: 'assinado'; readonly signedBy: string; readonly signedOn: string }
  | { readonly status: 'cancelado'; readonly cancelReason: string }

export type { ContractStatus }

/** Porta de saída dos contratos. O adaptador (Supabase) vive em infrastructure. */
export interface ContractRepository {
  list(): Promise<Result<Contract[]>>
  get(id: string): Promise<Result<Contract>>
  /** Devolve o id do contrato criado (sempre como rascunho). */
  create(input: NewContract): Promise<Result<string>>
  update(id: string, draft: ContractDraft): Promise<Result<void>>
  setStatus(id: string, change: StatusChange): Promise<Result<void>>
}

export interface TemplateRepository {
  list(): Promise<Result<ContractTemplate[]>>
  get(id: string): Promise<Result<ContractTemplate>>
  create(draft: ContractTemplateDraft): Promise<Result<string>>
  update(id: string, draft: ContractTemplateDraft): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

/**
 * De onde o contrato nasce: clientes e propostas aprovadas, só como "retratos" de leitura. Vem das
 * features de clientes e propostas, mas esta feature não depende delas — só desta porta.
 */
export interface ContractSources {
  clientOptions(): Promise<Result<ClientOption[]>>
  pendingProposals(): Promise<Result<ProposalOption[]>>
  proposal(id: string): Promise<Result<ProposalSnapshot>>
  client(id: string): Promise<Result<ClientSnapshot>>
  /** Dados da Domínia (contratada): razão social, CNPJ, endereço, representante e PIX. */
  company(): Promise<Result<CompanySnapshot>>
}
