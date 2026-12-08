import type { ContactRequestDraft } from '../domain/contact-request'
import type { Intake, IntakeDraft } from '../domain/intake'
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

/** Porta PÚBLICA de entrada da ficha (sem login). Só escreve; não devolve nada. */
export interface IntakeSubmitter {
  /** `honeypot`: campo-armadilha da página, que pessoas deixam vazio. */
  submit(draft: IntakeDraft, honeypot: string): Promise<Result<void>>
  /** Pedido de contato da página principal; cai na mesma fila e avisa a equipe. */
  submitContact(draft: ContactRequestDraft, honeypot: string): Promise<Result<void>>
}

/** Fila de revisão das fichas (só para quem edita clientes). */
export interface IntakeQueue {
  list(): Promise<Result<Intake[]>>
  /** Cria o cliente (lead) e o contato a partir da ficha; devolve o id do cliente. */
  convert(id: string): Promise<Result<string>>
  discard(id: string, reason: string): Promise<Result<void>>
}
