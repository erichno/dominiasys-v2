import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth } from '@/features/access-control'
import { buildVisit } from './browser-visit'
import { useSiteAnalytics } from './site-analytics-context'

/**
 * Conta as visitas ao site público (página principal, login e ficha cadastral). Não renderiza nada.
 * Só mede quem não está logado: a navegação da equipe e dos convidados no painel não é "acesso ao site".
 */
export function PageTracker() {
  const { analytics } = useSiteAnalytics()
  const { state } = useAuth()
  const { pathname, search } = useLocation()
  const last = useRef('')
  const anonymous = state.status === 'anonymous'

  useEffect(() => {
    if (!anonymous) return
    // Evita contar duas vezes a mesma página (o modo estrito do React executa o efeito em dobro no desenvolvimento).
    const key = `${pathname}?${search}`
    if (last.current === key) return
    last.current = key
    const visit = buildVisit(pathname, search)
    if (visit) void analytics.track(visit)
  }, [analytics, anonymous, pathname, search])

  return null
}
