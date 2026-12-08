import { createNotificationUseCases } from '../application/notification-use-cases'
import type { NotificationRepository } from '../application/ports'
import type { NotificationsServices } from '../application/services'
import type { Notification } from '../domain/notification'
import { appError, err, ok, okVoid, type Result } from '@/shared/kernel/result'

export const notification = (overrides: Partial<Notification> = {}): Notification => ({
  id: 'n1',
  kind: 'card_comment',
  title: 'Ana comentou em #1 · Corrigir login',
  body: 'Produto: Posso ajudar.',
  link: '/painel/quadros/board-1?card=c1',
  createdAt: '2026-12-05T10:00:00Z',
  readAt: null,
  ...overrides,
})

export class InMemoryNotificationRepository implements NotificationRepository {
  items: Notification[]
  readonly calls: string[] = []
  fail = false

  constructor(items: Notification[] = []) {
    this.items = items
  }

  private record(call: string): Result<void> {
    this.calls.push(call)
    return this.fail ? err(appError('network', 'Sem conexão.')) : okVoid
  }

  async list(limit: number): Promise<Result<Notification[]>> {
    const denied = this.record(`list:${limit}`)
    return denied.ok ? ok(this.items) : denied
  }

  async markRead(ids: readonly string[]) {
    const denied = this.record(`markRead:${ids.join(',')}`)
    if (denied.ok) {
      this.items = this.items.map((n) => (ids.includes(n.id) ? { ...n, readAt: '2026-12-05T12:00:00Z' } : n))
    }
    return denied
  }

  async markAllRead() {
    const denied = this.record('markAllRead')
    if (denied.ok) this.items = this.items.map((n) => ({ ...n, readAt: n.readAt ?? '2026-12-05T12:00:00Z' }))
    return denied
  }

  async remove(id: string) {
    const denied = this.record(`remove:${id}`)
    if (denied.ok) this.items = this.items.filter((n) => n.id !== id)
    return denied
  }
}

export function createFakeNotifications(items: Notification[] = []) {
  const repository = new InMemoryNotificationRepository(items)
  const services: NotificationsServices = {
    notifications: createNotificationUseCases({ notifications: repository }),
  }
  return { services, repository }
}
