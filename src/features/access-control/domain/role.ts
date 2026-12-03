/** Papéis do painel. Cada papel define o padrão de acesso de cada funcionalidade (tabela `features`). */
export const ROLES = ['superadmin', 'admin', 'staff'] as const
export type Role = (typeof ROLES)[number]

export const ROLE_LABELS: Readonly<Record<Role, string>> = {
  superadmin: 'Superadmin',
  admin: 'Administrador',
  staff: 'Equipe',
}

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role)

/** Papéis que só o superadmin pode criar, alterar ou desativar. */
export const isPrivilegedRole = (role: Role): boolean => role === 'superadmin' || role === 'admin'
