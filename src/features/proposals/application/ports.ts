import type { ClientOption, Proposal, ProposalDraft, ProposalStatus } from '../domain/proposal'
import type { ProposalTemplate, ProposalTemplateDraft } from '../domain/template'
import type { ClientSnapshot, CompanySnapshot } from '@/shared/kernel/party-values'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída: de onde vêm e para onde vão as propostas. O adaptador (Supabase) vive em infrastructure. */
export interface ProposalRepository {
  list(): Promise<Result<Proposal[]>>
  get(id: string): Promise<Result<Proposal>>
  /** `id` nulo cria. Salva cabeçalho e itens juntos; devolve o id. */
  save(id: string | null, draft: ProposalDraft): Promise<Result<string>>
  setStatus(id: string, status: ProposalStatus, decisionNote?: string): Promise<Result<void>>
  /** Aprova; `chosenPosition` é a posição do plano alternativo escolhido (obrigatório se houver planos). */
  approve(id: string, decisionNote: string, chosenPosition: number | null): Promise<Result<void>>
  /** Só rascunhos podem ser excluídos. */
  remove(id: string): Promise<Result<void>>
}

export interface TemplateRepository {
  list(): Promise<Result<ProposalTemplate[]>>
  get(id: string): Promise<Result<ProposalTemplate>>
  create(draft: ProposalTemplateDraft): Promise<Result<string>>
  update(id: string, draft: ProposalTemplateDraft): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

/** Clientes disponíveis para a proposta. Vem da feature de clientes, mas só como nome e id. */
export interface ClientDirectory {
  options(): Promise<Result<ClientOption[]>>
}

/**
 * Dados que preenchem o texto da proposta: o cliente e a própria empresa, só como "retratos" de leitura. Vêm
 * das features de clientes e de dados da empresa, mas esta feature depende só desta porta.
 */
export interface ProposalSources {
  clientSnapshot(id: string): Promise<Result<ClientSnapshot>>
  companySnapshot(): Promise<Result<CompanySnapshot>>
}
