// API pública da feature de controle de acesso. Outras features e o App só importam por aqui.
import { lazy } from 'react'
import './presentation/access-control.css'

export { AuthProvider } from './presentation/AuthProvider'
export { ProtectedRoute } from './presentation/ProtectedRoute'
export { RequirePermission } from './presentation/RequirePermission'
export { useAccess, useAuth } from './presentation/auth-context'
export { GUEST_HOME, PANEL_HOME } from './presentation/navigation'
export { RequireAudience } from './presentation/RequireAudience'
export { accessControlManifest } from './manifest'

export const LoginPage = lazy(() => import('./presentation/LoginPage'))
export const SetPasswordPage = lazy(() => import('./presentation/SetPasswordPage'))

export type { AccessControlServices } from './application/services'
export type { AccessContext } from './domain/access-context'
export type { AccessPolicy } from './domain/access-policy'
export type { FeatureKey, FeatureInfo } from './domain/feature'
export { displayName } from './domain/profile'
export { GUEST_ROLE, ROLE_LABELS } from './domain/role'
export type { ProfileRole, Role } from './domain/role'
