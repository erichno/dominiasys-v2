import type { Client, ClientContact, ClientDetail, ClientDraft, ContactDraft } from '../domain/client'
import type { Result } from '@/shared/kernel/result'

/** Porta de saída: de onde vêm e para onde vão os clientes. O adaptador (Supabase) vive em infrastructure. */
export interface ClientRepository {
  list(): Promise<Result<Client[]>>
  get(id: string): Promise<Result<ClientDetail>>
  /** Devolve o id do cliente criado. */
  create(draft: ClientDraft): Promise<Result<string>>
  update(id: string, draft: ClientDraft): Promise<Result<void>>
  setArchived(id: string, archived: boolean): Promise<Result<void>>
  addContact(clientId: string, draft: ContactDraft): Promise<Result<ClientContact>>
  updateContact(id: string, draft: ContactDraft): Promise<Result<void>>
  removeContact(id: string): Promise<Result<void>>
}
