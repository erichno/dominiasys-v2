import { type AccessLevel, toAccessLevel } from './access-level'
import type { FeatureKey } from './feature'
import type { ProfileRole } from './role'

/**
 * Espelho, no front, do que o banco decidiu (`perm_level`) para a pessoa logada.
 * Serve para montar menu e rotas; a regra REAL é aplicada no banco (RLS) e nas Edge Functions.
 */
export class AccessPolicy {
  readonly role: ProfileRole
  private readonly levels: Readonly<Record<FeatureKey, AccessLevel>>

  constructor(role: ProfileRole, levels: Readonly<Record<FeatureKey, unknown>>) {
    this.role = role
    this.levels = Object.fromEntries(
      Object.entries(levels).map(([key, value]) => [key, toAccessLevel(value)]),
    )
  }

  get isSuperadmin(): boolean {
    return this.role === 'superadmin'
  }

  levelOf(feature: FeatureKey): AccessLevel {
    return this.levels[feature] ?? 0
  }

  /** Superadmin vê e edita tudo, mesmo antes de o banco conhecer uma funcionalidade nova. */
  can(feature: FeatureKey, level: Exclude<AccessLevel, 0> = 1): boolean {
    return this.isSuperadmin || this.levelOf(feature) >= level
  }

  /** Basta ter o nível em QUALQUER uma das funcionalidades. */
  canAny(features: readonly FeatureKey[], level: Exclude<AccessLevel, 0> = 1): boolean {
    return features.some((feature) => this.can(feature, level))
  }
}
