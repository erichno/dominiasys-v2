// Regras de governança da gestão de usuários — PURAS (sem Deno, sem rede, sem banco), por isso testáveis
// com Vitest (rules.test.ts). O handler (index.ts) só orquestra: lê o estado, chama estas regras e grava.
//
// Coerência com o front: src/features/access-control/domain/team-rules.ts espelha estas regras para
// esconder na tela o que o servidor recusaria. QUEM DECIDE É ESTE ARQUIVO.

export const ROLES = ['superadmin', 'admin', 'staff'] as const
export type Role = (typeof ROLES)[number]

export const LEVELS = ['none', 'view', 'edit'] as const

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const PASSWORD_MIN_LENGTH = 10
export const PASSWORD_MAX_BYTES = 72

/** Violação de regra: `status` é o HTTP a devolver. */
export interface Violation {
  readonly status: number
  readonly message: string
}

export type Parsed<T> =
  { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Violation }

const bad = (message: string, status = 400): { ok: false; error: Violation } => ({
  ok: false,
  error: { status, message },
})
const good = <T>(value: T): Parsed<T> => ({ ok: true, value })

export const isRole = (value: unknown): value is Role => ROLES.includes(value as Role)
export const isPrivilegedRole = (role: Role): boolean => role === 'superadmin' || role === 'admin'

/** Só o superadmin cria, altera ou desativa administradores e superadmins. */
export const canManageRole = (actor: Role, target: Role): boolean =>
  !isPrivilegedRole(target) || actor === 'superadmin'

const PRIVILEGE_MESSAGE = 'Só o superadmin gerencia administradores.'
const LAST_SUPERADMIN_MESSAGE = 'É preciso manter pelo menos um superadmin ativo.'

// Entrada ---------------------------------------------------------------------------------------

export function parseEmail(raw: unknown): Parsed<string> {
  const email = String(raw ?? '')
    .trim()
    .toLowerCase()
  return email.length <= 254 && EMAIL_PATTERN.test(email) ? good(email) : bad('E-mail inválido.')
}

export function parseName(raw: unknown): Parsed<string> {
  const name = String(raw ?? '')
    .trim()
    .replace(/\s+/g, ' ')
  if (name.length < 2) return bad('Informe o nome.')
  return good(name.slice(0, 120))
}

/** Senha é opcional na criação (sem senha = convite por e-mail). */
export function parseOptionalPassword(raw: unknown): Parsed<string | null> {
  if (raw === undefined || raw === null || raw === '') return good(null)
  const password = String(raw)
  if (
    password.length < PASSWORD_MIN_LENGTH ||
    new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES
  ) {
    return bad(`A senha precisa ter de ${PASSWORD_MIN_LENGTH} a ${PASSWORD_MAX_BYTES} caracteres.`)
  }
  return good(password)
}

export function parseRole(raw: unknown): Parsed<Role> {
  return isRole(raw) ? good(raw) : bad('Perfil inválido.')
}

/** Só funcionalidades cadastradas e níveis válidos; "herdar" = a chave não existe. */
export function sanitizePermissions(
  raw: unknown,
  knownFeatures: ReadonlySet<string>,
): Record<string, string> {
  const out: Record<string, string> = {}
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [key, level] of Object.entries(raw)) {
      if (knownFeatures.has(key) && (LEVELS as readonly unknown[]).includes(level)) out[key] = level as string
    }
  }
  return out
}

// Autorização -----------------------------------------------------------------------------------

export interface Actor {
  readonly id: string
  readonly role: Role
}

export interface Target {
  readonly id: string
  readonly role: Role
}

export function checkCreate(actor: Actor, role: Role): Violation | null {
  return canManageRole(actor.role, role) ? null : { status: 403, message: PRIVILEGE_MESSAGE }
}

export interface UpdateCheck {
  actor: Actor
  target: Target
  newRole?: Role
  /** Superadmins ATIVOS, incluindo o alvo se ele for um. */
  activeSuperadmins: number
}

export function checkUpdate({ actor, target, newRole, activeSuperadmins }: UpdateCheck): Violation | null {
  if (!canManageRole(actor.role, target.role) || (newRole && !canManageRole(actor.role, newRole))) {
    return { status: 403, message: PRIVILEGE_MESSAGE }
  }
  if (newRole && newRole !== target.role) {
    if (target.id === actor.id) return { status: 400, message: 'Você não pode alterar o próprio perfil.' }
    if (target.role === 'superadmin' && activeSuperadmins <= 1)
      return { status: 400, message: LAST_SUPERADMIN_MESSAGE }
  }
  return null
}

export interface ActiveCheck {
  actor: Actor
  target: Target
  active: boolean
  activeSuperadmins: number
}

export function checkSetActive({ actor, target, active, activeSuperadmins }: ActiveCheck): Violation | null {
  if (target.id === actor.id) return { status: 400, message: 'Você não pode desativar o próprio acesso.' }
  if (!canManageRole(actor.role, target.role)) return { status: 403, message: PRIVILEGE_MESSAGE }
  if (!active && target.role === 'superadmin' && activeSuperadmins <= 1)
    return { status: 400, message: LAST_SUPERADMIN_MESSAGE }
  return null
}

export function checkReset(actor: Actor, target: Target): Violation | null {
  return canManageRole(actor.role, target.role) ? null : { status: 403, message: PRIVILEGE_MESSAGE }
}
