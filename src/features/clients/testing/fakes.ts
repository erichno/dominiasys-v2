// Adaptador EM MEMÓRIA da porta — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createClientUseCases } from '../application/client-use-cases'
import { createIntakeUseCases } from '../application/intake-use-cases'
import type { ClientRepository, IntakeQueue, IntakeSubmitter } from '../application/ports'
import type { ClientsServices } from '../application/services'
import type { Client, ClientContact, ClientDetail, ClientDraft, ContactDraft } from '../domain/client'
import type { ContactRequestDraft } from '../domain/contact-request'
import { EMPTY_INTAKE_DRAFT, type Intake, type IntakeDraft } from '../domain/intake'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const client = (overrides: Partial<Client> = {}): Client => ({
  id: 'client-1',
  kind: 'empresa',
  name: 'Acme Ltda',
  document: '',
  email: '',
  phone: '',
  website: '',
  segment: '',
  stage: 'ativo',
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
  archived: false,
  createdAt: '2026-12-01T10:00:00Z',
  ...overrides,
})

export const contact = (overrides: Partial<ClientContact> = {}): ClientContact => ({
  id: 'contact-1',
  clientId: 'client-1',
  name: 'Ana Souza',
  role: 'CTO',
  email: 'ana@acme.com',
  phone: '',
  primary: true,
  ...overrides,
})

const failure = () => err(appError('forbidden', 'Você não tem permissão para esta ação.'))

/** Repositório em memória. `fail` faz as chamadas falharem; `calls` registra o que foi pedido. */
export class InMemoryClientRepository implements ClientRepository {
  clients: Client[]
  contacts: ClientContact[]
  readonly calls: string[] = []
  fail = false
  private sequence = 0

  constructor(clients: Client[] = [client()], contacts: ClientContact[] = []) {
    this.clients = clients
    this.contacts = contacts
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? failure() : okVoid
  }

  async list() {
    const denied = this.record('list')
    return denied.ok ? ok(this.clients) : denied
  }

  async get(id: string): Promise<Result<ClientDetail>> {
    const denied = this.record(`get:${id}`)
    if (!denied.ok) return denied
    const found = this.clients.find((c) => c.id === id)
    return found
      ? ok({ client: found, contacts: this.contacts.filter((c) => c.clientId === id) })
      : err(appError('client-not-found', 'Cliente não encontrado.'))
  }

  async create(draft: ClientDraft) {
    const denied = this.record(`create:${draft.name}`)
    return denied.ok ? ok(`client-new-${++this.sequence}`) : denied
  }

  async update(id: string, draft: ClientDraft) {
    return this.record(`update:${id}:${draft.name}`)
  }

  async setArchived(id: string, archived: boolean) {
    return this.record(`setArchived:${id}:${archived}`)
  }

  async addContact(clientId: string, draft: ContactDraft): Promise<Result<ClientContact>> {
    const denied = this.record(`addContact:${clientId}:${draft.name}`)
    return denied.ok ? ok(contact({ id: `contact-new-${++this.sequence}`, clientId, ...draft })) : denied
  }

  async updateContact(id: string, draft: ContactDraft) {
    return this.record(`updateContact:${id}:${draft.name}`)
  }

  async removeContact(id: string) {
    return this.record(`removeContact:${id}`)
  }
}

export const intake = (overrides: Partial<Intake> = {}): Intake => ({
  ...EMPTY_INTAKE_DRAFT,
  id: 'intake-1',
  source: 'ficha',
  interest: '',
  status: 'pendente',
  name: 'Marketing Exemplo Ltda',
  document: '11222333000181',
  email: 'contato@exemplo.com',
  repName: 'Maria Exemplo',
  repDocument: '52998224725',
  submittedAt: '2026-12-02T09:00:00Z',
  clientId: null,
  discardReason: '',
  ...overrides,
})

/** Fila e envio público em memória. `submitted` guarda o que chegou (com o campo-armadilha). */
export class InMemoryIntake implements IntakeSubmitter, IntakeQueue {
  intakes: Intake[]
  readonly submitted: { draft: IntakeDraft; honeypot: string }[] = []
  readonly contacts: { draft: ContactRequestDraft; honeypot: string }[] = []
  readonly calls: string[] = []
  fail = false

  constructor(intakes: Intake[] = []) {
    this.intakes = intakes
  }

  async submit(draft: IntakeDraft, honeypot: string): Promise<Result<void>> {
    if (this.fail) return err(appError('rule-violation', 'Muitos envios no momento.'))
    this.submitted.push({ draft, honeypot })
    return okVoid
  }

  async submitContact(draft: ContactRequestDraft, honeypot: string): Promise<Result<void>> {
    if (this.fail) return err(appError('rule-violation', 'Muitos envios no momento.'))
    this.contacts.push({ draft, honeypot })
    return okVoid
  }

  async list() {
    return ok(this.intakes)
  }

  async convert(id: string): Promise<Result<string>> {
    this.calls.push(`convert:${id}`)
    if (this.fail) return failure()
    this.intakes = this.intakes.map((i) =>
      i.id === id ? { ...i, status: 'convertida', clientId: 'client-from-intake' } : i,
    )
    return ok('client-from-intake')
  }

  async discard(id: string, reason: string): Promise<Result<void>> {
    this.calls.push(`discard:${id}:${reason}`)
    if (this.fail) return failure()
    this.intakes = this.intakes.map((i) =>
      i.id === id ? { ...i, status: 'descartada', discardReason: reason } : i,
    )
    return okVoid
  }
}

export function createFakeClients(clients?: Client[], contacts?: ClientContact[], intakes?: Intake[]) {
  const repository = new InMemoryClientRepository(clients, contacts)
  const queue = new InMemoryIntake(intakes)
  const services: ClientsServices = {
    clients: createClientUseCases({ clients: repository }),
    intake: createIntakeUseCases({ submitter: queue, queue }),
  }
  return { services, clients: repository, intake: queue }
}
