import { parseEmail, parseFullName, parsePassword } from '../domain/credentials'
import { canEditMember, canManageRole } from '../domain/team-rules'
import type { Role } from '../domain/role'
import { isRole } from '../domain/role'
import type { PermissionOverrides, RoleDefaults, TeamMember } from '../domain/team-member'
import type { MemberChanges, TeamGateway } from './ports'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export interface InviteMemberCommand {
  email: string
  fullName: string
  role: string
  /** Vazio = convite por e-mail. */
  password?: string
  overrides: PermissionOverrides
}

export interface ChangeMemberCommand {
  fullName?: string
  role?: string
  overrides?: PermissionOverrides
}

export interface TeamUseCases {
  listMembers(): Promise<Result<TeamMember[]>>
  roleDefaults(): Promise<Result<RoleDefaults>>
  inviteMember(
    actorRole: Role,
    command: InviteMemberCommand,
  ): Promise<Result<{ id: string; invited: boolean }>>
  changeMember(actorRole: Role, member: TeamMember, command: ChangeMemberCommand): Promise<Result<void>>
  setMemberActive(actorRole: Role, member: TeamMember, active: boolean): Promise<Result<void>>
  sendPasswordReset(actorRole: Role, member: TeamMember): Promise<Result<void>>
}

const forbidden = () => err(appError('forbidden', 'Só o superadmin gerencia administradores.'))

/** Casos de uso da gestão de equipe. A decisão final é do servidor; aqui validamos cedo e com mensagem clara. */
export function createTeamUseCases(deps: { team: TeamGateway }): TeamUseCases {
  const { team } = deps
  return {
    listMembers: () => team.listMembers(),
    roleDefaults: () => team.roleDefaults(),

    async inviteMember(actorRole, command) {
      const email = parseEmail(command.email)
      if (!email.ok) return email
      const fullName = parseFullName(command.fullName)
      if (!fullName.ok) return fullName
      if (!isRole(command.role)) return err(appError('role-invalid', 'Perfil inválido.'))
      if (!canManageRole(actorRole, command.role)) return forbidden()
      let password: string | undefined
      if (command.password) {
        const parsed = parsePassword(command.password)
        if (!parsed.ok) return parsed
        password = parsed.value
      }
      return team.createMember({
        email: email.value,
        fullName: fullName.value,
        role: command.role,
        password,
        overrides: command.overrides,
      })
    },

    async changeMember(actorRole, member, command) {
      if (!canEditMember(actorRole, member)) return forbidden()
      const changes: { -readonly [K in keyof MemberChanges]: MemberChanges[K] } = {}
      if (command.fullName !== undefined) {
        const fullName = parseFullName(command.fullName)
        if (!fullName.ok) return fullName
        changes.fullName = fullName.value
      }
      if (command.role !== undefined) {
        if (!isRole(command.role)) return err(appError('role-invalid', 'Perfil inválido.'))
        if (member.isMe && command.role !== member.role) {
          return err(appError('self-role-change', 'Você não pode alterar o próprio perfil.'))
        }
        if (!canManageRole(actorRole, command.role)) return forbidden()
        changes.role = command.role
      }
      if (command.overrides !== undefined) changes.overrides = command.overrides
      if (Object.keys(changes).length === 0) return ok(undefined)
      return team.updateMember(member.id, changes)
    },

    async setMemberActive(actorRole, member, active) {
      if (member.isMe) return err(appError('self-deactivate', 'Você não pode desativar o próprio acesso.'))
      if (!canEditMember(actorRole, member)) return forbidden()
      return team.setMemberActive(member.id, active)
    },

    async sendPasswordReset(actorRole, member) {
      if (!canEditMember(actorRole, member)) return forbidden()
      return team.sendPasswordReset(member.id)
    },
  }
}
