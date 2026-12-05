// API pública da feature de notificações. Outras features e o App só importam por aqui.
import { lazy } from 'react'
import './presentation/notifications.css'

export { NotificationsProvider } from './presentation/NotificationsProvider'
export { NOTIFICATIONS_PATH, NotificationsLink } from './presentation/NotificationsLink'
export { useNotifications } from './presentation/notifications-context'
export type { NotificationsServices } from './application/services'

export const NotificationsPage = lazy(() => import('./presentation/NotificationsPage'))
