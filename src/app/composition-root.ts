import type { AppConfig } from './config'
import type { AccessControlServices } from '@/features/access-control'
import { createSupabaseAccessControl } from '@/features/access-control/infrastructure'
import type { BoardsServices } from '@/features/boards'
import { createSupabaseBoards } from '@/features/boards/infrastructure'
import { createSupabaseClient } from '@/shared/infrastructure/supabase-client'

export interface AppServices {
  readonly accessControl: AccessControlServices
  readonly boards: BoardsServices
}

/**
 * RAIZ DE COMPOSIÇÃO: o único lugar que conhece os adaptadores concretos (Supabase) e os liga aos
 * casos de uso. Trocar de Supabase por outro backend = reescrever só a infraestrutura e esta função.
 */
export function composeServices(config: AppConfig, appOrigin: string): AppServices {
  const client = createSupabaseClient(config.supabaseUrl, config.supabaseAnonKey)
  return {
    accessControl: createSupabaseAccessControl(client, appOrigin),
    boards: createSupabaseBoards(client),
  }
}
