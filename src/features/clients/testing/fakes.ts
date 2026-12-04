// Adaptador EM MEMÓRIA da porta — testa casos de uso e telas sem Supabase, sem rede e sem Docker.
import { createClientUseCases } from '../application/client-use-cases'
import type { ClientRepository } from '../application/ports'
import type { ClientsServices } from '../application/services'
import type { Client, ClientContact, ClientDetail, ClientDraft, ContactDraft } from '../domain/client'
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

export function createFakeClients(clients?: Client[], contacts?: ClientContact[]) {
  const repository = new InMemoryClientRepository(clients, contacts)
  const services: ClientsServices = { clients: createClientUseCases({ clients: repository }) }
  return { services, clients: repository }
}
