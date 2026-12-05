import { createBoardSharingUseCases } from '../application/board-sharing-use-cases'
import { createBoardUseCases } from '../application/board-use-cases'
import { createCardImportUseCases } from '../application/card-import-use-cases'
import { createCardUseCases } from '../application/card-use-cases'
import type { BoardsServices } from '../application/services'
import { SupabaseBoardRepository } from './supabase-board-repository'
import { SupabaseBoardSharingGateway } from './supabase-board-sharing-gateway'
import { SupabaseCardImportGateway } from './supabase-card-import-gateway'
import { SupabaseCardRepository } from './supabase-card-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso dos quadros sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseBoards(client: SupabaseClient): BoardsServices {
  const cards = new SupabaseCardRepository(client)
  return {
    boards: createBoardUseCases({ boards: new SupabaseBoardRepository(client) }),
    cards: createCardUseCases({ cards }),
    cardImport: createCardImportUseCases({ gateway: new SupabaseCardImportGateway(client), cards }),
    sharing: createBoardSharingUseCases({ gateway: new SupabaseBoardSharingGateway(client) }),
  }
}
