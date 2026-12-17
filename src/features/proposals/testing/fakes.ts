// Adaptadores EM MEMÓRIA das portas — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createProposalUseCases } from '../application/proposal-use-cases'
import { createTemplateUseCases } from '../application/template-use-cases'
import type {
  ClientDirectory,
  ProposalRepository,
  ProposalSources,
  TemplateRepository,
} from '../application/ports'
import type { ProposalsServices } from '../application/services'
import type {
  ClientOption,
  Proposal,
  ProposalDraft,
  ProposalItem,
  ProposalStatus,
  ProposalStep,
} from '../domain/proposal'
import type { ProposalTemplate, ProposalTemplateDraft } from '../domain/template'
import {
  clientFromJson,
  companyFromJson,
  type ClientSnapshot,
  type CompanySnapshot,
} from '@/shared/kernel/party-values'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const item = (overrides: Partial<ProposalItem> = {}): ProposalItem => ({
  line: 'solutions',
  billing: 'unico',
  title: 'Desenvolvimento',
  description: '',
  quantity: 1,
  unitCents: 500000,
  alternative: false,
  steps: [],
  ...overrides,
})

export const step = (overrides: Partial<ProposalStep> = {}): ProposalStep => ({
  title: 'Levantamento',
  description: '',
  billing: 'hora',
  quantity: 10,
  unitCents: 15000,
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
  body: '',
  validUntil: '',
  discountCents: 0,
  items: [item()],
  status: 'rascunho',
  sentAt: null,
  decidedAt: null,
  decisionNote: '',
  chosenPosition: null,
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
  /** Rascunhos gravados, na ordem, para conferir itens e etapas. */
  readonly saved: ProposalDraft[] = []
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
    this.saved.push(draft)
    const denied = this.record(`save:${id ?? 'new'}:${draft.title}:${draft.items.length}`)
    return denied.ok ? ok(id ?? `prop-new-${++this.sequence}`) : denied
  }

  async setStatus(id: string, status: ProposalStatus, decisionNote = '') {
    return this.record(`setStatus:${id}:${status}:${decisionNote}`)
  }

  async approve(id: string, decisionNote: string, chosenPosition: number | null) {
    return this.record(`approve:${id}:${decisionNote}:${chosenPosition ?? '-'}`)
  }

  async remove(id: string) {
    return this.record(`remove:${id}`)
  }
}

export const template = (overrides: Partial<ProposalTemplate> = {}): ProposalTemplate => ({
  id: 'tpl-1',
  name: 'Serviço recorrente',
  description: '',
  body: '# Condições\n\nPara {{cliente_nome}}.',
  active: true,
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export class InMemoryTemplateRepository implements TemplateRepository {
  templates: ProposalTemplate[]
  readonly calls: string[] = []
  private sequence = 0

  constructor(templates: ProposalTemplate[] = []) {
    this.templates = templates
  }

  async list() {
    return ok(this.templates)
  }

  async get(id: string): Promise<Result<ProposalTemplate>> {
    const found = this.templates.find((t) => t.id === id)
    return found ? ok(found) : err(appError('template-not-found', 'Modelo não encontrado.'))
  }

  async create(draft: ProposalTemplateDraft) {
    this.calls.push(`create:${draft.name}`)
    return ok(`tpl-new-${++this.sequence}`)
  }

  async update(id: string, draft: ProposalTemplateDraft) {
    this.calls.push(`update:${id}:${draft.name}`)
    return okVoid
  }

  async remove(id: string) {
    this.calls.push(`remove:${id}`)
    return okVoid
  }
}

export const clientSnapshot = (overrides: Partial<Record<string, unknown>> = {}): ClientSnapshot =>
  clientFromJson({ id: 'client-1', name: 'Acme Ltda', kind: 'empresa', ...overrides })

export const companySnapshot = (overrides: Partial<Record<string, unknown>> = {}): CompanySnapshot =>
  companyFromJson({ legal_name: 'Domínia Teste Ltda', ...overrides })

export class InMemoryProposalSources implements ProposalSources {
  client: ClientSnapshot
  company: CompanySnapshot

  constructor(client: ClientSnapshot = clientSnapshot(), company: CompanySnapshot = companySnapshot()) {
    this.client = client
    this.company = company
  }

  async clientSnapshot() {
    return ok(this.client)
  }

  async companySnapshot() {
    return ok(this.company)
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

export function createFakeProposals(
  proposals?: Proposal[],
  clients?: ClientOption[],
  templates?: ProposalTemplate[],
  sources: InMemoryProposalSources = new InMemoryProposalSources(),
) {
  const repository = new InMemoryProposalRepository(proposals)
  const templateRepository = new InMemoryTemplateRepository(templates)
  const services: ProposalsServices = {
    proposals: createProposalUseCases({
      proposals: repository,
      clients: new InMemoryClientDirectory(clients),
      templates: templateRepository,
      sources,
      today: () => '2026-12-04',
    }),
    templates: createTemplateUseCases({ templates: templateRepository }),
  }
  return { services, proposals: repository, templates: templateRepository, sources }
}
