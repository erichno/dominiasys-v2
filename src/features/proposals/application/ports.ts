import type { ClientOption, Proposal, ProposalDraft, ProposalStatus } from '../domain/proposal'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída: de onde vêm e para onde vão as propostas. O adaptador (Supabase) vive em infrastructure. */
export interface ProposalRepository {
  list(): Promise<Result<Proposal[]>>
  get(id: string): Promise<Result<Proposal>>
  /** `id` nulo cria. Salva cabeçalho e itens juntos; devolve o id. */
  save(id: string | null, draft: ProposalDraft): Promise<Result<string>>
  setStatus(id: string, status: ProposalStatus, decisionNote?: string): Promise<Result<void>>
  /** Só rascunhos podem ser excluídos. */
  remove(id: string): Promise<Result<void>>
}

/** Clientes disponíveis para a proposta. Vem da feature de clientes, mas só como nome e id. */
export interface ClientDirectory {
  options(): Promise<Result<ClientOption[]>>
}
