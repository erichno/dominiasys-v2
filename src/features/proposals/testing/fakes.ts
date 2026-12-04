// Adaptadores EM MEMÓRIA das portas — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createProposalUseCases } from '../application/proposal-use-cases'
import type { ClientDirectory, ProposalRepository } from '../application/ports'
import type { ProposalsServices } from '../application/services'
import type { ClientOption, Proposal, ProposalDraft, ProposalItem, ProposalStatus } from '../domain/proposal'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const item = (overrides: Partial<ProposalItem> = {}): ProposalItem => ({
  line: 'solutions',
  billing: 'unico',
  title: 'Desenvolvimento',
  description: '',
  quantity: 1,
  unitCents: 500000,
  ...overrides,
})

export const proposal = (overrides: Partial<Proposal> = {}): Proposal => ({
  id: 'prop-1',
  number: 1,
  clientId: 'client-1',
  title: 'Portal do cliente',
  summary: '',
  deliveryNotes: '',
  paymentTerms: '',
  validUntil: '',
  discountCents: 0,
  items: [item()],
  status: 'rascunho',
  sentAt: null,
  decidedAt: null,
  decisionNote: '',
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export const clientOption = (overrides: Partial<ClientOption> = {}): ClientOption => ({
  id: 'client-1',
  name: 'Acme Ltda',
  archived: false,
  ...overrides,
})

const failure = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Repositório em memória. `fail` faz as chamadas falharem; `calls` registra o que foi pedido. */
export class InMemoryProposalRepository implements ProposalRepository {
  proposals: Proposal[]
  readonly calls: string[] = []
  fail = false
  private sequence = 0

  constructor(proposals: Proposal[] = [proposal()]) {
    this.proposals = proposals
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async list() {
    const denied = this.record('list')
    return denied.ok ? ok(this.proposals) : denied
  }

  async get(id: string): Promise<Result<Proposal>> {
    const denied = this.record(`get:${id}`)
    if (!denied.ok) return denied
    const found = this.proposals.find((p) => p.id === id)
    return found ? ok(found) : err(appError('proposal-not-found', 'Proposta não encontrada.'))
  }

  async save(id: string | null, draft: ProposalDraft) {
    const denied = this.record(`save:${id ?? 'new'}:${draft.title}:${draft.items.length}`)
    return denied.ok ? ok(id ?? `prop-new-${++this.sequence}`) : denied
  }

  async setStatus(id: string, status: ProposalStatus, decisionNote = '') {
    return this.record(`setStatus:${id}:${status}:${decisionNote}`)
  }

  async remove(id: string) {
    return this.record(`remove:${id}`)
  }
}

export class InMemoryClientDirectory implements ClientDirectory {
  private readonly clients: ClientOption[]

  constructor(clients: ClientOption[] = [clientOption()]) {
    this.clients = clients
  }

  async options() {
    return ok(this.clients)
  }
}

export function createFakeProposals(proposals?: Proposal[], clients?: ClientOption[]) {
  const repository = new InMemoryProposalRepository(proposals)
  const services: ProposalsServices = {
    proposals: createProposalUseCases({
      proposals: repository,
      clients: new InMemoryClientDirectory(clients),
    }),
  }
  return { services, proposals: repository }
}
