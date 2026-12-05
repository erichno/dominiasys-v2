import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAccess } from './auth-context'
import { GUEST_HOME, PANEL_HOME } from './navigation'
import { GUEST_ROLE } from '../domain/role'

/**
 * Separa as duas áreas logadas. O painel é da equipe: o convidado de um quadro é levado aos quadros dele. A área
 * de convidados (`/quadros`) abre para o convidado; a equipe é levada ao mesmo quadro dentro do painel.
 * Isto só organiza a navegação — o que cada um consegue ler ou gravar é decidido no banco (RLS).
 */
export function RequireAudience({ audience, children }: { audience: 'team' | 'guest'; children: ReactNode }) {
  const { profile } = useAccess()
  const isGuest = profile.role === GUEST_ROLE
  if (audience === 'team' && isGuest) return <Navigate to={GUEST_HOME} replace />
  if (audience === 'guest' && !isGuest) return <Navigate to={PANEL_HOME} replace />
  return <>{children}</>
}
