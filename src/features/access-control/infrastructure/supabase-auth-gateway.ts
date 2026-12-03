import type { AuthError, Session } from '@supabase/supabase-js'
import type { AuthGateway, AuthSession } from '../application/ports'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, okVoid } from '@/shared/kernel/result'

const toAuthSession = (session: Session | null): AuthSession | null =>
  session ? { userId: session.user.id, email: session.user.email ?? null } : null

/** Mensagens genéricas de propósito: não revelam se o e-mail existe (evita enumeração de contas). */
function translateAuthError(error: AuthError) {
  if (error.status === 429 || /rate limit/i.test(error.message)) {
    return appError('rate-limited', 'Muitas tentativas. Aguarde alguns minutos e tente de novo.')
  }
  if (error.code === 'invalid_credentials' || /invalid login credentials/i.test(error.message)) {
    return appError('invalid-credentials', 'E-mail ou senha incorretos.')
  }
  if (error.code === 'user_banned') return appError('account-disabled', 'Esta conta está desativada.')
  if (error.code === 'same_password')
    return appError('same-password', 'A nova senha precisa ser diferente da atual.')
  if (error.code === 'weak_password') return appError('weak-password', 'Escolha uma senha mais forte.')
  return appError('auth-failed', 'Não foi possível concluir. Tente novamente.')
}

export class SupabaseAuthGateway implements AuthGateway {
  private readonly client: SupabaseClient
  /** Origem do app, usada no link dos e-mails (ex.: https://sistema.dominia.com.br). */
  private readonly appOrigin: string

  constructor(client: SupabaseClient, appOrigin: string) {
    this.client = client
    this.appOrigin = appOrigin
  }

  async getSession() {
    const { data } = await this.client.auth.getSession()
    return toAuthSession(data.session)
  }

  onSessionChange(listener: (session: AuthSession | null) => void) {
    // O callback não pode chamar outros métodos do supabase-js (risco de deadlock): só repassa o estado.
    const { data } = this.client.auth.onAuthStateChange((_event, session) => listener(toAuthSession(session)))
    return () => data.subscription.unsubscribe()
  }

  async signInWithPassword(email: string, password: string) {
    const { error } = await this.client.auth.signInWithPassword({ email, password })
    return error ? err(translateAuthError(error)) : okVoid
  }

  async signOut() {
    await this.client.auth.signOut()
  }

  async sendPasswordReset(email: string) {
    const { error } = await this.client.auth.resetPasswordForEmail(email, {
      redirectTo: `${this.appOrigin}/definir-senha`,
    })
    return error ? err(translateAuthError(error)) : okVoid
  }

  async updatePassword(newPassword: string) {
    const { error } = await this.client.auth.updateUser({ password: newPassword })
    return error ? err(translateAuthError(error)) : okVoid
  }
}
