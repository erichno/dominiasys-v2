import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AccessContext } from '../domain/access-context'
import type { AccessControlServices } from '../application/services'
import type { AuthSession } from '../application/ports'
import { AuthContext, type AuthContextValue, type AuthState } from './auth-context'
import { appError, type Result } from '@/shared/kernel/result'

interface LoadedAccess {
  readonly userId: string
  readonly result: Result<AccessContext>
}

const ACCOUNT_DISABLED = appError('account-disabled', 'Esta conta está desativada. Fale com o administrador.')

function deriveState(session: AuthSession | null | undefined, loaded: LoadedAccess | null): AuthState {
  if (session === undefined) return { status: 'loading' }
  if (session === null) return { status: 'anonymous' }
  // Resultado de outra pessoa (troca de usuário): ainda carregando o acesso desta.
  if (!loaded || loaded.userId !== session.userId) return { status: 'loading' }
  if (!loaded.result.ok) return { status: 'access-error', session, error: loaded.result.error }
  if (!loaded.result.value.profile.active) return { status: 'access-error', session, error: ACCOUNT_DISABLED }
  return { status: 'authenticated', session, access: loaded.result.value }
}

export function AuthProvider({
  services,
  children,
}: {
  services: AccessControlServices
  children: ReactNode
}) {
  // undefined = ainda não sabemos; null = sem sessão.
  const [session, setSession] = useState<AuthSession | null | undefined>(undefined)
  const [loaded, setLoaded] = useState<LoadedAccess | null>(null)
  const [reloadTick, setReloadTick] = useState(0)
  const userId = session?.userId

  useEffect(() => {
    let active = true
    void services.auth.restoreSession().then((restored) => {
      if (active) setSession((current) => (current === undefined ? restored : current))
    })
    const stopObserving = services.auth.observeSession((next) => {
      // Renovar o token a cada hora não troca de pessoa: mantém a referência para não recarregar tudo.
      setSession((current) => (current && next && current.userId === next.userId ? current : next))
    })
    return () => {
      active = false
      stopObserving()
    }
  }, [services])

  useEffect(() => {
    if (!userId) return
    let active = true
    void services.auth.loadAccessContext().then((result) => {
      if (active) setLoaded({ userId, result })
    })
    return () => {
      active = false
    }
  }, [services, userId, reloadTick])

  const refreshAccess = useCallback(() => setReloadTick((tick) => tick + 1), [])

  // Quem voltou à aba depois de um admin mudar o acesso dela vê o menu correto, sem precisar sair e entrar.
  useEffect(() => {
    if (!userId) return
    const onVisible = () => document.visibilityState === 'visible' && refreshAccess()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refreshAccess])

  const value = useMemo<AuthContextValue>(
    () => ({
      state: deriveState(session, loaded),
      services,
      signIn: (email, password) => services.auth.signIn(email, password),
      signOut: () => services.auth.signOut(),
      requestPasswordReset: (email) => services.auth.requestPasswordReset(email),
      setNewPassword: (password) => services.auth.setNewPassword(password),
      refreshAccess,
    }),
    [session, loaded, services, refreshAccess],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
