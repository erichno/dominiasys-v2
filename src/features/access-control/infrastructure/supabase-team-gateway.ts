import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js'
import type { MemberChanges, NewMemberInput, TeamGateway } from '../application/ports'
import { ACCESS_LEVEL_NAMES, type AccessLevelName } from '../domain/access-level'
import { isRole, ROLES } from '../domain/role'
import type { PermissionOverrides, RoleDefaults, TeamMember } from '../domain/team-member'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, okVoid, type AppError, type Result } from '@/shared/kernel/result'

interface MemberDto {
  id: string
  full_name: string | null
  email: string | null
  role: string
  permissions: Record<string, unknown> | null
  active: boolean
  last_sign_in_at: string | null
  is_me: boolean
}

const FALLBACK_ERROR = appError('team-request-failed', 'Não foi possível concluir. Tente novamente.')
const UNREACHABLE_ERROR = appError(
  'team-service-unreachable',
  'Não foi possível falar com o serviço de usuários. Verifique se a função "users" está publicada e se este endereço consta em ALLOWED_ORIGINS.',
)

const toOverrides = (raw: Record<string, unknown> | null): PermissionOverrides =>
  Object.fromEntries(
    Object.entries(raw ?? {}).filter(([, level]) => ACCESS_LEVEL_NAMES.includes(level as AccessLevelName)),
  ) as PermissionOverrides

const toMember = (dto: MemberDto): TeamMember | null =>
  isRole(dto.role)
    ? {
        id: dto.id,
        fullName: dto.full_name,
        email: dto.email,
        role: dto.role,
        overrides: toOverrides(dto.permissions),
        active: dto.active,
        lastSignInAt: dto.last_sign_in_at,
        isMe: dto.is_me,
      }
    : null

/** Extrai a mensagem `{ error }` que a Edge Function devolve em respostas de erro. */
async function readFunctionError(error: unknown): Promise<AppError> {
  if (error instanceof FunctionsHttpError) {
    const body = (await error.context.json().catch(() => null)) as { error?: unknown } | null
    if (typeof body?.error === 'string') return appError(`http-${error.context.status}`, body.error)
  }
  // Sem resposta da função (bloqueio de CORS, função ausente ou fora do ar): não é erro da pessoa.
  if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) return UNREACHABLE_ERROR
  return FALLBACK_ERROR
}

export class SupabaseTeamGateway implements TeamGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  private async call<T>(body: Record<string, unknown>): Promise<Result<T>> {
    const { data, error } = await this.client.functions.invoke('users', { body })
    if (error) return err(await readFunctionError(error))
    return ok(data as T)
  }

  async listMembers() {
    const result = await this.call<MemberDto[]>({ action: 'list' })
    if (!result.ok) return result
    return ok(result.value.map(toMember).filter((m): m is TeamMember => m !== null))
  }

  async roleDefaults() {
    const { data, error } = await this.client.rpc('role_defaults')
    if (error || !data) return err(FALLBACK_ERROR)
    const defaults = data as Record<string, Record<string, 0 | 1 | 2>>
    return ok(Object.fromEntries(ROLES.map((role) => [role, defaults[role] ?? {}])) as RoleDefaults)
  }

  createMember(input: NewMemberInput) {
    return this.call<{ id: string; invited: boolean }>({
      action: 'create',
      email: input.email,
      name: input.fullName,
      role: input.role,
      password: input.password,
      permissions: input.overrides,
    })
  }

  async updateMember(id: string, changes: MemberChanges) {
    const result = await this.call<unknown>({
      action: 'update',
      id,
      name: changes.fullName,
      role: changes.role,
      permissions: changes.overrides,
    })
    return result.ok ? okVoid : result
  }

  async setMemberActive(id: string, active: boolean) {
    const result = await this.call<unknown>({ action: 'set_active', id, active })
    return result.ok ? okVoid : result
  }

  async sendPasswordReset(id: string) {
    const result = await this.call<unknown>({ action: 'reset', id })
    return result.ok ? okVoid : result
  }
}
