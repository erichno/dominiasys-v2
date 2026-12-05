import { Suspense } from 'react'
import { Outlet } from 'react-router-dom'
import { displayName, useAccess, useAuth } from '@/features/access-control'
import { BrandLogo, Button, Spinner } from '@/shared/ui'

/**
 * Casca da área de quem foi convidado para um quadro: só o logotipo, o nome e "Sair". Não há menu nem link
 * para o painel — a pessoa só alcança os quadros em que foi incluída (e o banco garante isso).
 */
export function GuestLayout() {
  const { profile } = useAccess()
  const { signOut } = useAuth()
  return (
    <div className="guest">
      <header className="guest__bar ds-no-print">
        <BrandLogo size={32} />
        <span className="guest__user">{displayName(profile)}</span>
        <Button variant="ghost" size="sm" onClick={() => void signOut()}>
          Sair
        </Button>
      </header>
      <main className="guest__content">
        <Suspense fallback={<Spinner />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}
