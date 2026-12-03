import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from './auth-context'
import { Button, Spinner } from '@/shared/ui'

/** Exige login (e conta ativa). Quem não está logado vai para /login e volta para onde estava. */
export function ProtectedRoute() {
  const { state, signOut, refreshAccess } = useAuth()
  const location = useLocation()

  if (state.status === 'loading') {
    return (
      <div className="access-fullscreen">
        <Spinner />
      </div>
    )
  }

  if (state.status === 'anonymous') {
    return <Navigate to="/login" replace state={{ from: `${location.pathname}${location.search}` }} />
  }

  if (state.status === 'access-error') {
    return (
      <div className="access-fullscreen" role="alert">
        <p>{state.error.message}</p>
        <div className="access-fullscreen__actions">
          {state.error.code !== 'account-disabled' && (
            <Button onClick={refreshAccess}>Tentar novamente</Button>
          )}
          <Button variant="secondary" onClick={() => void signOut()}>
            Sair
          </Button>
        </div>
      </div>
    )
  }

  return <Outlet />
}
