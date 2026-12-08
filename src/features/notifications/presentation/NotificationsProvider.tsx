import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { NotificationsContext, type NotificationsValue } from './notifications-context'
import type { NotificationsServices } from '../application/services'
import { unreadCount, type Notification } from '../domain/notification'
import { GUEST_ROLE, useAuth } from '@/features/access-control'

/** Atualiza a lista a cada minuto e ao voltar para a aba: é o que dá o "aviso" sem depender de tempo real. */
const REFRESH_MS = 60_000
const NO_ITEMS: readonly Notification[] = []

/**
 * Notificações de quem está logado na equipe. O convidado de um quadro não recebe avisos (ele é quem os gera),
 * então para ele nada é carregado.
 */
export function NotificationsProvider({
  services,
  children,
}: {
  services: NotificationsServices
  children: ReactNode
}) {
  const { state } = useAuth()
  const active = state.status === 'authenticated' && state.access.profile.role !== GUEST_ROLE
  // Começa em 'loading' porque, com a pessoa da equipe logada, a primeira busca sai assim que a tela monta.
  const [loaded, setStatus] = useState<NotificationsValue['status']>('loading')
  const [loadedItems, setItems] = useState<readonly Notification[]>([])
  // Sem login (ou convidado): nada é mostrado, mesmo que sobre algo de uma sessão anterior.
  const status: NotificationsValue['status'] = active ? loaded : 'idle'
  const items = active ? loadedItems : NO_ITEMS
  const [tick, setTick] = useState(0)
  const { notifications } = services

  useEffect(() => {
    if (!active) return
    let current = true
    void notifications.list().then((result) => {
      if (!current) return
      if (result.ok) {
        setItems(result.value)
        setStatus('ready')
      } else setStatus((previous) => (previous === 'ready' ? 'ready' : 'error'))
    })
    return () => {
      current = false
    }
  }, [active, notifications, tick])

  useEffect(() => {
    if (!active) return
    const refresh = () => setTick((value) => value + 1)
    const timer = window.setInterval(refresh, REFRESH_MS)
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [active])

  const refresh = useCallback(() => setTick((value) => value + 1), [])

  const value = useMemo<NotificationsValue>(() => {
    // Atualiza a tela na hora e confirma no servidor; se o servidor recusar, volta ao que ele tem.
    const confirm = (result: { ok: boolean }) => {
      if (!result.ok) refresh()
    }
    return {
      status,
      items,
      unread: unreadCount(items),
      refresh,
      markRead(ids) {
        const now = new Date().toISOString()
        setItems((list) => list.map((n) => (ids.includes(n.id) && !n.readAt ? { ...n, readAt: now } : n)))
        void notifications.markRead(ids).then(confirm)
      },
      markAllRead() {
        const now = new Date().toISOString()
        setItems((list) => list.map((n) => ({ ...n, readAt: n.readAt ?? now })))
        void notifications.markAllRead().then(confirm)
      },
      remove(id) {
        setItems((list) => list.filter((n) => n.id !== id))
        void notifications.remove(id).then(confirm)
      },
    }
  }, [status, items, notifications, refresh])

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>
}
