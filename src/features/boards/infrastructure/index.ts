import { createBoardUseCases } from '../application/board-use-cases'
import { createCardUseCases } from '../application/card-use-cases'
import type { BoardsServices } from '../application/services'
import { SupabaseBoardRepository } from './supabase-board-repository'
import { SupabaseCardRepository } from './supabase-card-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso dos quadros sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseBoards(client: SupabaseClient): BoardsServices {
  return {
    boards: createBoardUseCases({ boards: new SupabaseBoardRepository(client) }),
    cards: createCardUseCases({ cards: new SupabaseCardRepository(client) }),
  }
}
