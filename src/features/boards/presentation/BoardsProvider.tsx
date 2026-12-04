import type { ReactNode } from 'react'
import type { BoardsServices } from '../application/services'
import { BoardsContext } from './boards-context'

/** Entrega os casos de uso dos quadros às telas. A raiz de composição (src/app) fornece os `services`. */
export function BoardsProvider({ services, children }: { services: BoardsServices; children: ReactNode }) {
  return <BoardsContext.Provider value={services}>{children}</BoardsContext.Provider>
}
