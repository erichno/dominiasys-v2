import type { AccessContext } from '../domain/access-context'
import type { PermissionOverrides, RoleDefaults, TeamMember } from '../domain/team-member'
import type { Role } from '../domain/role'
import type { Result } from '@/shared/kernel/result'

/**
 * Portas (lado "de saída" da arquitetura hexagonal): o que a aplicação PRECISA do mundo externo.
 * Quem implementa é a camada de infraestrutura (hoje, Supabase); os testes usam implementações em memória.
 */

export interface AuthSession {
  readonly userId: string
  readonly email: string | null
}

export interface AuthGateway {
  getSession(): Promise<AuthSession | null>
  /** Avisa login, logout e renovação de token. Devolve a função que cancela a assinatura. */
  onSessionChange(listener: (session: AuthSession | null) => void): () => void
  signInWithPassword(email: string, password: string): Promise<Result<void>>
  signOut(): Promise<void>
  /** Envia o link de redefinição. Não revela se o e-mail existe. */
  sendPasswordReset(email: string): Promise<Result<void>>
  /** Define a senha da sessão atual (convite ou recuperação). */
  updatePassword(newPassword: string): Promise<Result<void>>
}

export interface AccessRepository {
  /** Perfil e permissões efetivas da pessoa logada, como o banco calculou. */
  loadAccessContext(): Promise<Result<AccessContext>>
}

export interface NewMemberInput {
  readonly email: string
  readonly fullName: string
  readonly role: Role
  /** Sem senha: a pessoa recebe um convite por e-mail para criar a própria. */
  readonly password?: string
  readonly overrides: PermissionOverrides
}

export interface MemberChanges {
  readonly fullName?: string
  readonly role?: Role
  readonly overrides?: PermissionOverrides
}

export interface TeamGateway {
  listMembers(): Promise<Result<TeamMember[]>>
  roleDefaults(): Promise<Result<RoleDefaults>>
  createMember(input: NewMemberInput): Promise<Result<{ id: string; invited: boolean }>>
  updateMember(id: string, changes: MemberChanges): Promise<Result<void>>
  setMemberActive(id: string, active: boolean): Promise<Result<void>>
  sendPasswordReset(id: string): Promise<Result<void>>
}
