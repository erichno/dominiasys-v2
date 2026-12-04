import type { ClientRepository } from './ports'
import type { Client, ClientContact, ClientDetail, ClientDraft, ContactDraft } from '../domain/client'
import { parseClientDraft, parseContactDraft } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface ClientUseCases {
  list(): Promise<Result<Client[]>>
  get(id: string): Promise<Result<ClientDetail>>
  create(draft: ClientDraft): Promise<Result<string>>
  update(id: string, draft: ClientDraft): Promise<Result<void>>
  /** Cliente não se exclui (propostas e contratos dependem dele): arquiva-se, e dá para desarquivar. */
  setArchived(id: string, archived: boolean): Promise<Result<void>>
  addContact(clientId: string, draft: ContactDraft): Promise<Result<ClientContact>>
  updateContact(id: string, draft: ContactDraft): Promise<Result<void>>
  removeContact(id: string): Promise<Result<void>>
}

/** Casos de uso dos clientes. Validam cedo; a decisão final (RLS) é do banco. */
export function createClientUseCases(deps: { clients: ClientRepository }): ClientUseCases {
  const { clients } = deps
  return {
    list: () => clients.list(),
    get: (id) => clients.get(id),

    async create(draft) {
      const parsed = parseClientDraft(draft)
      return parsed.ok ? clients.create(parsed.value) : parsed
    },

    async update(id, draft) {
      const parsed = parseClientDraft(draft)
      return parsed.ok ? clients.update(id, parsed.value) : parsed
    },

    setArchived: (id, archived) => clients.setArchived(id, archived),

    async addContact(clientId, draft) {
      const parsed = parseContactDraft(draft)
      return parsed.ok ? clients.addContact(clientId, parsed.value) : parsed
    },

    async updateContact(id, draft) {
      const parsed = parseContactDraft(draft)
      return parsed.ok ? clients.updateContact(id, parsed.value) : parsed
    },

    removeContact: (id) => clients.removeContact(id),
  }
}
