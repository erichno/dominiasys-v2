import type { BoardSharingGateway } from './ports'
import { parsePassword, parseShareInput, type BoardMember, type ShareInput } from '../domain/sharing'
import type { Result } from '@/shared/kernel/result'

export interface BoardSharingUseCases {
  members(boardId: string): Promise<Result<BoardMember[]>>
  share(boardId: string, input: ShareInput): Promise<Result<{ created: boolean; invited: boolean }>>
  unshare(boardId: string, userId: string): Promise<Result<{ blocked: boolean }>>
  setPassword(boardId: string, userId: string, password: string): Promise<Result<void>>
  sendPasswordReset(boardId: string, userId: string): Promise<Result<void>>
}

/** Casos de uso do compartilhamento de quadros. Validam cedo; quem decide de verdade é o servidor. */
export function createBoardSharingUseCases(deps: { gateway: BoardSharingGateway }): BoardSharingUseCases {
  const { gateway } = deps
  return {
    members: (boardId) => gateway.list(boardId),

    async share(boardId, input) {
      const parsed = parseShareInput(input)
      if (!parsed.ok) return parsed
      return gateway.add(boardId, parsed.value)
    },

    unshare: (boardId, userId) => gateway.remove(boardId, userId),

    async setPassword(boardId, userId, password) {
      const parsed = parsePassword(password)
      if (!parsed.ok) return parsed
      return gateway.setPassword(boardId, userId, parsed.value)
    },

    sendPasswordReset: (boardId, userId) => gateway.sendPasswordReset(boardId, userId),
  }
}
