import type { AccessPolicy } from './access-policy'
import type { FeatureInfo } from './feature'
import type { Profile } from './profile'

/** Tudo o que o painel precisa saber sobre a pessoa logada. */
export interface AccessContext {
  readonly profile: Profile
  readonly policy: AccessPolicy
  readonly features: readonly FeatureInfo[]
}
