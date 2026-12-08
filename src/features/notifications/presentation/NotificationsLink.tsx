import { NavLink } from 'react-router-dom'
import { useNotifications } from './notifications-context'

export const NOTIFICATIONS_PATH = '/painel/notificacoes'

/** Item de menu "Notificações" com o contador de não lidas. */
export function NotificationsLink({ className }: { className?: string }) {
  const { unread } = useNotifications()
  return (
    <NavLink to={NOTIFICATIONS_PATH} className={className}>
      Notificações
      {unread > 0 && (
        <span className="nt-badge" aria-label={`${unread} não lida${unread === 1 ? '' : 's'}`}>
          {unread > 99 ? '99+' : unread}
        </span>
      )}
    </NavLink>
  )
}
