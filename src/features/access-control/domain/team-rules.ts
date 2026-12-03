import { isPrivilegedRole, type Role } from './role'
import type { TeamMember } from './team-member'

/**
 * Regras de governança da equipe, usadas pela tela para esconder o que o servidor recusaria.
 * Quem DECIDE é a Edge Function `users` (supabase/functions/users/rules.ts) — mantenha as duas coerentes.
 */

/** Só o superadmin cria, altera ou desativa administradores e superadmins. */
export function canManageRole(actorRole: Role, targetRole: Role): boolean {
  return !isPrivilegedRole(targetRole) || actorRole === 'superadmin'
}

/** Papéis que `actorRole` pode atribuir. */
export function assignableRoles(actorRole: Role, all: readonly Role[]): Role[] {
  return all.filter((role) => canManageRole(actorRole, role))
}

export function canEditMember(actorRole: Role, member: TeamMember): boolean {
  return canManageRole(actorRole, member.role)
}

/** Ninguém altera o próprio papel nem desativa o próprio acesso. */
export function canChangeRoleOf(actorRole: Role, member: TeamMember): boolean {
  return !member.isMe && canEditMember(actorRole, member)
}

export const canToggleActive = canChangeRoleOf
