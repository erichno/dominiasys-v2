import type { Role } from './role'

export interface Profile {
  readonly id: string
  readonly fullName: string | null
  readonly email: string | null
  readonly role: Role
  readonly active: boolean
}

/** Nome para saudações e listas: nome completo, senão a parte local do e-mail. */
export function displayName(profile: Pick<Profile, 'fullName' | 'email'>): string {
  return profile.fullName?.trim() || profile.email?.split('@')[0] || 'Usuário'
}
