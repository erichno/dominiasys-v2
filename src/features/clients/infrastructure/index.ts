import { createClientUseCases } from '../application/client-use-cases'
import { createIntakeUseCases } from '../application/intake-use-cases'
import type { ClientsServices } from '../application/services'
import { SupabaseClientRepository } from './supabase-client-repository'
import { SupabaseIntakeRepository } from './supabase-intake-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso dos clientes sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseClients(client: SupabaseClient): ClientsServices {
  const intake = new SupabaseIntakeRepository(client)
  return {
    clients: createClientUseCases({ clients: new SupabaseClientRepository(client) }),
    intake: createIntakeUseCases({ submitter: intake, queue: intake }),
  }
}
