import type { ClientDirectory, ProposalRepository } from './ports'
import type { ClientOption, Proposal, ProposalDraft } from '../domain/proposal'
import { checkSendable, parseProposalDraft } from '../domain/validation'
import { appError, err, type Result } from '@/shared/kernel/result'

export interface ProposalUseCases {
  list(): Promise<Result<Proposal[]>>
  get(id: string): Promise<Result<Proposal>>
  clientOptions(): Promise<Result<ClientOption[]>>
  /** `id` nulo cria. Devolve o id da proposta salva. */
  save(id: string | null, draft: ProposalDraft): Promise<Result<string>>
  /** Confere a proposta salva e muda para "enviada". */
  send(id: string): Promise<Result<void>>
  approve(id: string, note: string): Promise<Result<void>>
  decline(id: string, note: string): Promise<Result<void>>
  /** Volta a "rascunho" para poder editar (enviada ou recusada). */
  reopen(id: string): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

const NOTE_MAX = 1000

/** Casos de uso das propostas. Validam cedo; a decisão final (RLS e gatilhos) é do banco. */
export function createProposalUseCases(deps: {
  proposals: ProposalRepository
  clients: ClientDirectory
}): ProposalUseCases {
  const { proposals, clients } = deps

  const decide = async (id: string, status: 'aprovada' | 'recusada', note: string) => {
    const trimmed = note.trim()
    if (trimmed.length > NOTE_MAX)
      return err(appError('too-long', `A anotação aceita até ${NOTE_MAX} caracteres.`))
    return proposals.setStatus(id, status, trimmed)
  }

  return {
    list: () => proposals.list(),
    get: (id) => proposals.get(id),
    clientOptions: () => clients.options(),

    async save(id, draft) {
      const parsed = parseProposalDraft(draft)
      return parsed.ok ? proposals.save(id, parsed.value) : parsed
    },

    async send(id) {
      const loaded = await proposals.get(id)
      if (!loaded.ok) return loaded
      const sendable = checkSendable(loaded.value)
      return sendable.ok ? proposals.setStatus(id, 'enviada') : sendable
    },

    approve: (id, note) => decide(id, 'aprovada', note),
    decline: (id, note) => decide(id, 'recusada', note),
    reopen: (id) => proposals.setStatus(id, 'rascunho'),
    remove: (id) => proposals.remove(id),
  }
}
