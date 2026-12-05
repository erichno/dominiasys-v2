import type { BoardSharingGateway } from '../application/ports'
import type { BoardMember, ShareCommand } from '../domain/sharing'
import { invokeFunction } from '@/shared/infrastructure/edge-functions'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, ok, type Result } from '@/shared/kernel/result'

const UNREACHABLE = appError(
  'board-share-unreachable',
  'Não foi possível falar com o serviço de compartilhamento. Verifique se a função "board-share" está publicada e se este endereço consta em ALLOWED_ORIGINS.',
)

interface MemberDto {
  user_id: string
  full_name: string | null
  email: string | null
  active: boolean
  invite_pending: boolean
  added_at: string
  first_seen_at: string | null
  last_seen_at: string | null
  visits: number
}

const toMember = (dto: MemberDto): BoardMember => ({
  userId: dto.user_id,
  name: dto.full_name,
  email: dto.email,
  active: dto.active,
  invitePending: dto.invite_pending,
  addedAt: dto.added_at,
  firstSeenAt: dto.first_seen_at,
  lastSeenAt: dto.last_seen_at,
  visits: dto.visits,
})

/** Tudo passa pela Edge Function `board-share`: criar o login e a participação exige a chave de serviço. */
export class SupabaseBoardSharingGateway implements BoardSharingGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  private call<T>(body: Record<string, unknown>): Promise<Result<T>> {
    return invokeFunction<T>(this.client, 'board-share', body, UNREACHABLE)
  }

  async list(boardId: string) {
    const result = await this.call<MemberDto[]>({ action: 'list', board_id: boardId })
    return result.ok ? ok(result.value.map(toMember)) : result
  }

  add(boardId: string, command: ShareCommand) {
    return this.call<{ created: boolean; invited: boolean }>({
      action: 'add',
      board_id: boardId,
      email: command.email,
      name: command.name ?? undefined,
      password: command.password ?? undefined,
    })
  }

  remove(boardId: string, userId: string) {
    return this.call<{ blocked: boolean }>({ action: 'remove', board_id: boardId, user_id: userId })
  }

  async setPassword(boardId: string, userId: string, password: string) {
    const result = await this.call<unknown>({
      action: 'set_password',
      board_id: boardId,
      user_id: userId,
      password,
    })
    return result.ok ? ok(undefined) : result
  }

  async sendPasswordReset(boardId: string, userId: string) {
    const result = await this.call<unknown>({ action: 'reset', board_id: boardId, user_id: userId })
    return result.ok ? ok(undefined) : result
  }
}
