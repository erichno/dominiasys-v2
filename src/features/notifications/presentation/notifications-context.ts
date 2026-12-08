import { createContext, useContext } from 'react'
import type { Notification } from '../domain/notification'

export interface NotificationsValue {
  readonly status: 'idle' | 'loading' | 'ready' | 'error'
  readonly items: readonly Notification[]
  readonly unread: number
  refresh(): void
  markRead(ids: readonly string[]): void
  markAllRead(): void
  remove(id: string): void
}

const NONE: NotificationsValue = {
  status: 'idle',
  items: [],
  unread: 0,
  refresh: () => undefined,
  markRead: () => undefined,
  markAllRead: () => undefined,
  remove: () => undefined,
}

export const NotificationsContext = createContext<NotificationsValue>(NONE)

/** Sem <NotificationsProvider> (ex.: telas isoladas em teste) não há avisos, e nada quebra. */
export const useNotifications = (): NotificationsValue => useContext(NotificationsContext)
