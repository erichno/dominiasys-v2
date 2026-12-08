import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useNotifications } from './notifications-context'
import { isUnread, safeLink, timeAgo } from '../domain/notification'
import { Alert, Button, Card, Spinner } from '@/shared/ui'

/** "Agora" que se renova a cada minuto, para o "há 5 min" não ficar parado numa tela aberta. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}

/** Rota /painel/notificacoes: o que os convidados dos quadros fizeram (entradas e comentários). */
export default function NotificationsPage() {
  const { status, items, unread, markRead, markAllRead, remove } = useNotifications()
  const now = useNow()

  return (
    <div className="nt-page">
      <header className="nt-page__head">
        <div>
          <h1>Notificações</h1>
          <p className="nt-muted">
            Avisos do que as pessoas com quem você compartilhou quadros fazem: quando entram e quando
            comentam.
          </p>
        </div>
        {unread > 0 && (
          <Button variant="secondary" onClick={markAllRead}>
            Marcar todas como lidas
          </Button>
        )}
      </header>

      {status === 'loading' && <Spinner />}
      {status === 'error' && <Alert tone="danger">Não foi possível carregar as notificações.</Alert>}
      {status !== 'error' && items.length === 0 && status !== 'loading' && (
        <Card className="nt-empty">
          <h2>Nenhuma notificação</h2>
          <p className="nt-muted">
            Quando alguém com quem você compartilhou um quadro entrar ou comentar, o aviso aparece aqui.
          </p>
        </Card>
      )}

      <ul className="nt-list">
        {items.map((item) => {
          const link = safeLink(item.link)
          return (
            <li key={item.id} className="nt-item" data-unread={isUnread(item) || undefined}>
              <div className="nt-item__main">
                <p className="nt-item__title">
                  {isUnread(item) && <span className="nt-dot" aria-label="Não lida" />}
                  {link ? (
                    <Link to={link} onClick={() => markRead([item.id])}>
                      {item.title}
                    </Link>
                  ) : (
                    item.title
                  )}
                </p>
                {item.body && <p className="nt-muted nt-item__body">{item.body}</p>}
                <p className="nt-muted nt-item__when">{timeAgo(item.createdAt, now)}</p>
              </div>
              <div className="ds-actions">
                {isUnread(item) && (
                  <Button variant="ghost" size="sm" onClick={() => markRead([item.id])}>
                    Marcar como lida
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => remove(item.id)}
                  aria-label={`Apagar: ${item.title}`}
                >
                  Apagar
                </Button>
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
