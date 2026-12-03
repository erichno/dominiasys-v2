import { createContext, useContext } from 'react'
import type { AccessContext } from '../domain/access-context'
import type { AccessControlServices } from '../application/services'
import type { AuthSession } from '../application/ports'
import type { AppError, Result } from '@/shared/kernel/result'

export type AuthState =
  | { readonly status: 'loading' }
  | { readonly status: 'anonymous' }
  | { readonly status: 'authenticated'; readonly session: AuthSession; readonly access: AccessContext }
  /** Logado, mas o acesso não pôde ser carregado ou a conta está desativada. */
  | { readonly status: 'access-error'; readonly session: AuthSession; readonly error: AppError }

export interface AuthContextValue {
  readonly state: AuthState
  readonly services: AccessControlServices
  signIn(email: string, password: string): Promise<Result<void>>
  signOut(): Promise<void>
  requestPasswordReset(email: string): Promise<Result<void>>
  setNewPassword(password: string): Promise<Result<void>>
  /** Recarrega perfil e permissões (ex.: depois de o admin mudar o acesso desta pessoa). */
  refreshAccess(): void
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth deve ser usado dentro de <AuthProvider>.')
  return value
}

/** Acesso da pessoa logada. Só dentro de rotas protegidas (<ProtectedRoute>). */
export function useAccess(): AccessContext {
  const { state } = useAuth()
  if (state.status !== 'authenticated') throw new Error('useAccess exige uma sessão autenticada.')
  return state.access
}
