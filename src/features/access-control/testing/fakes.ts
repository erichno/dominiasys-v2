// Adaptadores EM MEMÓRIA das portas — o que a arquitetura hexagonal permite: testar casos de uso e
// telas sem Supabase, sem rede e sem Docker.
import { createAuthUseCases } from '../application/auth-use-cases'
import type { AccessControlServices } from '../application/services'
import { createTeamUseCases } from '../application/team-use-cases'
import type { AccessRepository, AuthGateway, AuthSession, TeamGateway } from '../application/ports'
import type { AccessContext } from '../domain/access-context'
import { AccessPolicy } from '../domain/access-policy'
import type { ProfileRole } from '../domain/role'
import type { TeamMember } from '../domain/team-member'
import { ok, okVoid, type Result } from '@/shared/kernel/result'

export const session = (userId = 'user-1'): AuthSession => ({ userId, email: `${userId}@dominia.test` })

export function accessContext(
  role: ProfileRole,
  levels: Record<string, number> = {},
  overrides: { active?: boolean } = {},
): AccessContext {
  return {
    profile: {
      id: 'user-1',
      fullName: 'Maria Souza',
      email: 'maria@dominia.test',
      role,
      active: overrides.active ?? true,
    },
    policy: new AccessPolicy(role, levels),
    features: [
      { key: 'usuarios', label: 'Usuários e permissões', hint: '', position: 10, superadminOnly: false },
      { key: 'consulting', label: 'Consulting', hint: '', position: 100, superadminOnly: false },
    ],
  }
}

export class FakeAuthGateway implements AuthGateway {
  current: AuthSession | null
  readonly calls: string[] = []
  private listeners = new Set<(s: AuthSession | null) => void>()
  signInResult: Result<void> = okVoid

  constructor(initial: AuthSession | null = null) {
    this.current = initial
  }

  async getSession() {
    return this.current
  }
  onSessionChange(listener: (s: AuthSession | null) => void) {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }
  emit(next: AuthSession | null) {
    this.current = next
    this.listeners.forEach((l) => l(next))
  }
  async signInWithPassword(email: string, password: string) {
    this.calls.push(`signIn:${email}:${password}`)
    if (this.signInResult.ok) this.emit(session())
    return this.signInResult
  }
  async signOut() {
    this.calls.push('signOut')
    this.emit(null)
  }
  async sendPasswordReset(email: string) {
    this.calls.push(`reset:${email}`)
    return okVoid
  }
  async updatePassword(password: string) {
    this.calls.push(`updatePassword:${password}`)
    return okVoid
  }
}

export class FakeAccessRepository implements AccessRepository {
  loads = 0
  context: AccessContext
  constructor(context: AccessContext) {
    this.context = context
  }
  async loadAccessContext(): Promise<Result<AccessContext>> {
    this.loads++
    return ok(this.context)
  }
}

export class FakeTeamGateway implements TeamGateway {
  readonly calls: { method: string; args: unknown[] }[] = []
  members: TeamMember[] = []
  private record(method: string, ...args: unknown[]) {
    this.calls.push({ method, args })
  }
  async listMembers() {
    return ok(this.members)
  }
  async roleDefaults() {
    return ok({ superadmin: {}, admin: {}, staff: {} })
  }
  async createMember(input: unknown) {
    this.record('createMember', input)
    return ok({ id: 'new-id', invited: true })
  }
  async updateMember(id: string, changes: unknown) {
    this.record('updateMember', id, changes)
    return okVoid
  }
  async setMemberActive(id: string, active: boolean) {
    this.record('setMemberActive', id, active)
    return okVoid
  }
  async sendPasswordReset(id: string) {
    this.record('sendPasswordReset', id)
    return okVoid
  }
}

export const member = (overrides: Partial<TeamMember> = {}): TeamMember => ({
  id: 'member-1',
  fullName: 'João Lima',
  email: 'joao@dominia.test',
  role: 'staff',
  overrides: {},
  active: true,
  lastSignInAt: null,
  isMe: false,
  ...overrides,
})

export function fakeServices(
  options: { auth?: FakeAuthGateway; access?: FakeAccessRepository; team?: FakeTeamGateway } = {},
) {
  const auth = options.auth ?? new FakeAuthGateway()
  const access = options.access ?? new FakeAccessRepository(accessContext('staff'))
  const team = options.team ?? new FakeTeamGateway()
  const services: AccessControlServices = {
    auth: createAuthUseCases({ auth, access }),
    team: createTeamUseCases({ team }),
  }
  return { services, auth, access, team }
}
