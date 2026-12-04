import type { ClientRepository } from '../application/ports'
import type { Client, ClientContact, ClientDetail, ClientDraft, ContactDraft } from '../domain/client'
import {
  CLIENT_COLUMNS,
  CONTACT_COLUMNS,
  toClient,
  toClientRow,
  toContact,
  toContactRow,
  type ClientRow,
  type ContactRow,
} from './rows'
import { fromQuery, fromWrite, readAll } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export class SupabaseClientRepository implements ClientRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(): Promise<Result<Client[]>> {
    const rows = await readAll<ClientRow>((from, to) =>
      this.client.from('clients').select(CLIENT_COLUMNS).order('name').order('id').range(from, to),
    )
    return rows.ok ? ok(rows.value.map(toClient)) : rows
  }

  async get(id: string): Promise<Result<ClientDetail>> {
    const [client, contacts] = await Promise.all([
      this.client.from('clients').select(CLIENT_COLUMNS).eq('id', id).maybeSingle<ClientRow>(),
      this.client
        .from('client_contacts')
        .select(CONTACT_COLUMNS)
        .eq('client_id', id)
        .order('is_primary', { ascending: false })
        .order('created_at')
        .returns<ContactRow[]>(),
    ])
    const found = fromQuery(client)
    if (!found.ok) return found
    if (!found.value) return err(appError('client-not-found', 'Cliente não encontrado.'))
    const list = fromQuery(contacts)
    if (!list.ok) return list
    return ok({ client: toClient(found.value), contacts: list.value.map(toContact) })
  }

  async create(draft: ClientDraft): Promise<Result<string>> {
    const created = fromQuery(
      await this.client.from('clients').insert(toClientRow(draft)).select('id').single<{ id: string }>(),
    )
    return created.ok ? ok(created.value.id) : created
  }

  async update(id: string, draft: ClientDraft): Promise<Result<void>> {
    return fromWrite(await this.client.from('clients').update(toClientRow(draft)).eq('id', id).select('id'))
  }

  async setArchived(id: string, archived: boolean): Promise<Result<void>> {
    return fromWrite(
      await this.client.from('clients').update({ is_archived: archived }).eq('id', id).select('id'),
    )
  }

  async addContact(clientId: string, draft: ContactDraft): Promise<Result<ClientContact>> {
    const created = fromQuery(
      await this.client
        .from('client_contacts')
        .insert({ client_id: clientId, ...toContactRow(draft) })
        .select(CONTACT_COLUMNS)
        .single<ContactRow>(),
    )
    return created.ok ? ok(toContact(created.value)) : created
  }

  async updateContact(id: string, draft: ContactDraft): Promise<Result<void>> {
    return fromWrite(
      await this.client.from('client_contacts').update(toContactRow(draft)).eq('id', id).select('id'),
    )
  }

  async removeContact(id: string): Promise<Result<void>> {
    return fromWrite(await this.client.from('client_contacts').delete().eq('id', id).select('id'))
  }
}
