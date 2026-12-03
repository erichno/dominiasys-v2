import type { ReactNode } from 'react'
import { useAccess } from './auth-context'
import type { FeatureKey } from '../domain/feature'
import { Alert } from '@/shared/ui'

interface RequirePermissionProps {
  feature: FeatureKey | readonly FeatureKey[]
  /** 1 = ver (padrão), 2 = editar. */
  level?: 1 | 2
  children: ReactNode
}

/**
 * Libera a página conforme a permissão da funcionalidade. Com acesso só de leitura a página abre com
 * um aviso. A regra REAL vale no banco (RLS); isto só evita mostrar telas que dariam erro.
 */
export function RequirePermission({ feature, level = 1, children }: RequirePermissionProps) {
  const { policy } = useAccess()
  const features = Array.isArray(feature) ? feature : [feature]

  if (!policy.canAny(features, level)) {
    return (
      <div className="access-forbidden">
        <h2>Sem permissão</h2>
        <p>Seu acesso não inclui esta área. Fale com o administrador.</p>
      </div>
    )
  }

  return (
    <>
      {!policy.canAny(features, 2) && (
        <Alert tone="warning">Você tem acesso só para visualizar esta área.</Alert>
      )}
      {children}
    </>
  )
}
