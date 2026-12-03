import { createAuthUseCases } from '../application/auth-use-cases'
import type { AccessControlServices } from '../application/services'
import { createTeamUseCases } from '../application/team-use-cases'
import { SupabaseAccessRepository } from './supabase-access-repository'
import { SupabaseAuthGateway } from './supabase-auth-gateway'
import { SupabaseTeamGateway } from './supabase-team-gateway'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso de controle de acesso sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseAccessControl(
  client: SupabaseClient,
  appOrigin: string,
): AccessControlServices {
  return {
    auth: createAuthUseCases({
      auth: new SupabaseAuthGateway(client, appOrigin),
      access: new SupabaseAccessRepository(client),
    }),
    team: createTeamUseCases({ team: new SupabaseTeamGateway(client) }),
  }
}
