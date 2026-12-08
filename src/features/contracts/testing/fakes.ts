// Adaptadores EM MEMÓRIA das portas — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createContractUseCases } from '../application/contract-use-cases'
import type {
  ContractRepository,
  ContractSources,
  NewContract,
  StatusChange,
  TemplateRepository,
} from '../application/ports'
import type { ContractsServices } from '../application/services'
import { createTemplateUseCases } from '../application/template-use-cases'
import type {
  ClientOption,
  Contract,
  ContractDraft,
  ContractTemplate,
  ContractTemplateDraft,
} from '../domain/contract'
import type { ClientSnapshot, ProposalOption, ProposalSnapshot } from '../domain/source'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const contract = (overrides: Partial<Contract> = {}): Contract => ({
  id: 'contract-1',
  number: 1,
  clientId: 'client-1',
  proposalId: null,
  templateId: null,
  title: 'Contrato Acme',
  body: '# Objeto\n\nPrestação de serviços.',
  valueCents: 450000,
  monthlyCents: 90000,
  startsOn: '2027-01-10',
  endsOn: '2027-12-31',
  status: 'rascunho',
  sentAt: null,
  signedOn: '',
  signedBy: '',
  cancelReason: '',
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export const template = (overrides: Partial<ContractTemplate> = {}): ContractTemplate => ({
  id: 'tpl-1',
  name: 'Prestação de serviços',
  description: '',
  body: 'Contrato com {{cliente_nome}} em {{data_hoje}}.',
  active: true,
  updatedAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export const clientOption = (overrides: Partial<ClientOption> = {}): ClientOption => ({
  id: 'client-1',
  name: 'Acme Ltda',
  archived: false,
  ...overrides,
})

export const clientSnapshot = (overrides: Partial<ClientSnapshot> = {}): ClientSnapshot => ({
  id: 'client-1',
  name: 'Acme Ltda',
  kind: 'empresa',
  document: '11222333000181',
  email: 'contato@acme.com',
  phone: '',
  street: 'Rua das Flores',
  streetNumber: '249',
  complement: '',
  district: 'Centro',
  zip: '80010000',
  city: 'Curitiba',
  state: 'PR',
  repName: 'Maria Exemplo',
  repDocument: '52998224725',
  repRole: 'Sócia-administradora',
  contact: { name: 'Ana Souza', role: 'CTO', email: 'ana@acme.com', phone: '' },
  ...overrides,
})

export const companySnapshot = (overrides: Partial<CompanySnapshot> = {}): CompanySnapshot => ({
  municipalRegistration: '',
  cnae: '',
  serviceCode: '',
  serviceDescription: '',
  legalName: 'Domínia Teste Ltda',
  document: '11222333000181',
  street: 'Rua Modelo',
  streetNumber: '51',
  complement: 'Sala 104',
  district: 'Centro',
  zip: '12246875',
  city: 'São José dos Campos',
  state: 'SP',
  phone: '(12) 3000-0000',
  email: 'contato@dominia.test',
  repName: 'Fulano de Tal',
  repDocument: '52998224725',
  repRole: 'Sócio-administrador',
  pixKey: '11222333000181',
  bank: 'Banco Teste',
  beneficiary: 'Domínia Teste Ltda',
  ...overrides,
})

export const proposalSnapshot = (overrides: Partial<ProposalSnapshot> = {}): ProposalSnapshot => ({
  id: 'prop-1',
  number: 7,
  title: 'Portal do cliente',
  summary: 'Portal com login e painel.',
  deliveryNotes: '8 semanas',
  paymentTerms: '50% no aceite',
  validUntil: '',
  discountCents: 50000,
  items: [
    {
      line: 'solutions',
      billing: 'unico',
      title: 'Desenvolvimento',
      description: '',
      quantity: 1,
      unitCents: 500000,
    },
    {
      line: 'solutions',
      billing: 'mensal',
      title: 'Sustentação',
      description: '',
      quantity: 1,
      unitCents: 90000,
    },
  ],
  client: clientSnapshot(),
  ...overrides,
})

export const proposalOption = (overrides: Partial<ProposalOption> = {}): ProposalOption => ({
  id: 'prop-1',
  number: 7,
  title: 'Portal do cliente',
  clientId: 'client-1',
  clientName: 'Acme Ltda',
  decidedAt: '2026-12-02T10:00:00Z',
  ...overrides,
})

const failure = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Repositório de contratos em memória. `fail` faz as chamadas falharem; `calls` registra o que foi pedido. */
export class InMemoryContractRepository implements ContractRepository {
  contracts: Contract[]
  created: NewContract[] = []
  readonly calls: string[] = []
  fail = false
  private sequence = 0

  constructor(contracts: Contract[] = [contract()]) {
    this.contracts = contracts
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async list() {
    const denied = this.record('list')
    return denied.ok ? ok(this.contracts) : denied
  }

  async get(id: string): Promise<Result<Contract>> {
    const denied = this.record(`get:${id}`)
    if (!denied.ok) return denied
    const found = this.contracts.find((c) => c.id === id)
    return found ? ok(found) : err(appError('contract-not-found', 'Contrato não encontrado.'))
  }

  async create(input: NewContract) {
    const denied = this.record(`create:${input.title}`)
    if (!denied.ok) return denied
    this.created.push(input)
    return ok(`contract-new-${++this.sequence}`)
  }

  async update(id: string, draft: ContractDraft) {
    return this.record(`update:${id}:${draft.title}`)
  }

  async setStatus(id: string, change: StatusChange) {
    const detail =
      change.status === 'assinado'
        ? `:${change.signedBy}:${change.signedOn}`
        : change.status === 'cancelado'
          ? `:${change.cancelReason}`
          : ''
    return this.record(`setStatus:${id}:${change.status}${detail}`)
  }
}

export class InMemoryTemplateRepository implements TemplateRepository {
  templates: ContractTemplate[]
  readonly calls: string[] = []
  fail = false

  constructor(templates: ContractTemplate[] = [template()]) {
    this.templates = templates
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async list() {
    const denied = this.record('templates.list')
    return denied.ok ? ok(this.templates) : denied
  }

  async get(id: string): Promise<Result<ContractTemplate>> {
    const denied = this.record(`templates.get:${id}`)
    if (!denied.ok) return denied
    const found = this.templates.find((t) => t.id === id)
    return found ? ok(found) : err(appError('template-not-found', 'Modelo não encontrado.'))
  }

  async create(draft: ContractTemplateDraft) {
    const denied = this.record(`templates.create:${draft.name}`)
    return denied.ok ? ok('tpl-new') : denied
  }

  async update(id: string, draft: ContractTemplateDraft) {
    return this.record(`templates.update:${id}:${draft.name}`)
  }

  async remove(id: string) {
    return this.record(`templates.remove:${id}`)
  }
}

export class InMemoryContractSources implements ContractSources {
  clients: ClientOption[]
  proposals: ProposalSnapshot[]
  companyProfile: CompanySnapshot

  constructor(
    clients: ClientOption[] = [clientOption()],
    proposals: ProposalSnapshot[] = [proposalSnapshot()],
    companyProfile: CompanySnapshot = companySnapshot(),
  ) {
    this.clients = clients
    this.proposals = proposals
    this.companyProfile = companyProfile
  }

  async company() {
    return ok(this.companyProfile)
  }

  async clientOptions() {
    return ok(this.clients)
  }

  async pendingProposals() {
    return ok(
      this.proposals.map((p) =>
        proposalOption({
          id: p.id,
          number: p.number,
          title: p.title,
          clientId: p.client.id,
          clientName: p.client.name,
        }),
      ),
    )
  }

  async proposal(id: string): Promise<Result<ProposalSnapshot>> {
    const found = this.proposals.find((p) => p.id === id)
    return found ? ok(found) : err(appError('proposal-not-found', 'Proposta aprovada não encontrada.'))
  }

  async client(id: string): Promise<Result<ClientSnapshot>> {
    const found =
      this.proposals.map((p) => p.client).find((c) => c.id === id) ??
      (id === 'client-1' ? clientSnapshot() : null)
    return found ? ok(found) : err(appError('client-not-found', 'Cliente não encontrado.'))
  }
}

export function createFakeContracts(
  options: {
    contracts?: Contract[]
    templates?: ContractTemplate[]
    clients?: ClientOption[]
    proposals?: ProposalSnapshot[]
    company?: CompanySnapshot
  } = {},
) {
  const contracts = new InMemoryContractRepository(options.contracts)
  const templates = new InMemoryTemplateRepository(options.templates)
  const sources = new InMemoryContractSources(options.clients, options.proposals, options.company)
  const services: ContractsServices = {
    contracts: createContractUseCases({ contracts, templates, sources, today: () => '2026-12-04' }),
    templates: createTemplateUseCases({ templates }),
  }
  return { services, contracts, templates, sources }
}
