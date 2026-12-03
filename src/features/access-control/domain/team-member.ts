import type { AccessLevelName } from './access-level'
import type { FeatureKey } from './feature'
import type { Role } from './role'

/** Ajustes individuais sobre o padrão do papel. Funcionalidade ausente = "herdar do papel". */
export type PermissionOverrides = Readonly<Partial<Record<FeatureKey, AccessLevelName>>>

export interface TeamMember {
  readonly id: string
  readonly fullName: string | null
  readonly email: string | null
  readonly role: Role
  readonly overrides: PermissionOverrides
  readonly active: boolean
  readonly lastSignInAt: string | null
  /** Registro da própria pessoa logada (ela não altera o próprio papel nem se desativa). */
  readonly isMe: boolean
}

/** Padrão de cada papel por funcionalidade (para a tela mostrar o que é herdado). */
export type RoleDefaults = Readonly<Record<Role, Readonly<Record<FeatureKey, 0 | 1 | 2>>>>
