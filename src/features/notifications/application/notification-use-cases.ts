import type { NotificationRepository } from './ports'
import type { Notification } from '../domain/notification'
import type { Result } from '@/shared/kernel/result'

export const NOTIFICATION_LIMIT = 50

export interface NotificationUseCases {
  list(): Promise<Result<Notification[]>>
  markRead(ids: readonly string[]): Promise<Result<void>>
  markAllRead(): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

export function createNotificationUseCases(deps: {
  notifications: NotificationRepository
}): NotificationUseCases {
  const { notifications } = deps
  return {
    list: () => notifications.list(NOTIFICATION_LIMIT),
    markRead: (ids) => notifications.markRead(ids),
    markAllRead: () => notifications.markAllRead(),
    remove: (id) => notifications.remove(id),
  }
}
