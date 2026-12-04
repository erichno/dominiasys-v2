import { createClientUseCases } from '../application/client-use-cases'
import type { ClientsServices } from '../application/services'
import { SupabaseClientRepository } from './supabase-client-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso dos clientes sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseClients(client: SupabaseClient): ClientsServices {
  return { clients: createClientUseCases({ clients: new SupabaseClientRepository(client) }) }
}
