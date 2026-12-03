import { parseEmail, parsePassword } from '../domain/credentials'
import type { AccessRepository, AuthGateway, AuthSession } from './ports'
import { err, type Result } from '@/shared/kernel/result'
import type { AccessContext } from '../domain/access-context'

export interface AuthUseCases {
  restoreSession(): Promise<AuthSession | null>
  observeSession(listener: (session: AuthSession | null) => void): () => void
  signIn(email: string, password: string): Promise<Result<void>>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<Result<void>>
  setNewPassword(password: string): Promise<Result<void>>
  loadAccessContext(): Promise<Result<AccessContext>>
}

/** Casos de uso de autenticação: validam a entrada e orquestram as portas. Não conhecem Supabase nem React. */
export function createAuthUseCases(deps: { auth: AuthGateway; access: AccessRepository }): AuthUseCases {
  const { auth, access } = deps
  return {
    restoreSession: () => auth.getSession(),
    observeSession: (listener) => auth.onSessionChange(listener),

    async signIn(rawEmail, password) {
      const email = parseEmail(rawEmail)
      if (!email.ok) return email
      // No login não se aplica a regra de força: contas antigas continuam entrando; só exige preenchimento.
      if (!password) return err({ code: 'password-required', message: 'Informe a senha.' })
      return auth.signInWithPassword(email.value, password)
    },

    signOut: () => auth.signOut(),

    async requestPasswordReset(rawEmail) {
      const email = parseEmail(rawEmail)
      if (!email.ok) return email
      return auth.sendPasswordReset(email.value)
    },

    async setNewPassword(rawPassword) {
      const password = parsePassword(rawPassword)
      if (!password.ok) return password
      return auth.updatePassword(password.value)
    },

    loadAccessContext: () => access.loadAccessContext(),
  }
}
