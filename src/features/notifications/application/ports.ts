import type { Notification } from '../domain/notification'
import type { Result } from '@/shared/kernel/result'

export interface NotificationRepository {
  /** As mais recentes primeiro. */
  list(limit: number): Promise<Result<Notification[]>>
  markRead(ids: readonly string[]): Promise<Result<void>>
  markAllRead(): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}
