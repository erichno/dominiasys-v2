import { createContext, useContext } from 'react'
import type { BoardsServices } from '../application/services'

export const BoardsContext = createContext<BoardsServices | undefined>(undefined)

export function useBoards(): BoardsServices {
  const services = useContext(BoardsContext)
  if (!services) throw new Error('useBoards deve ser usado dentro de <BoardsProvider>.')
  return services
}
