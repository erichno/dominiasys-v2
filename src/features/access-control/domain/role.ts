/** Papéis do painel. Cada papel define o padrão de acesso de cada funcionalidade (tabela `features`). */
export const ROLES = ['superadmin', 'admin', 'staff'] as const
export type Role = (typeof ROLES)[number]

/**
 * Papel de quem não é da equipe: convidado de um quadro compartilhado. Não aparece na gestão de usuários e não
 * tem nenhuma funcionalidade do painel; a área dele é `/quadros`.
 */
export const GUEST_ROLE = 'collaborator'
export type ProfileRole = Role | typeof GUEST_ROLE

export const ROLE_LABELS: Readonly<Record<ProfileRole, string>> = {
  superadmin: 'Superadmin',
  admin: 'Administrador',
  staff: 'Equipe',
  collaborator: 'Convidado',
}

export const isProfileRole = (value: unknown): value is ProfileRole => isRole(value) || value === GUEST_ROLE

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role)

/** Papéis que só o superadmin pode criar, alterar ou desativar. */
export const isPrivilegedRole = (role: Role): boolean => role === 'superadmin' || role === 'admin'
