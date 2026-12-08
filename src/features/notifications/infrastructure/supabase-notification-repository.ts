import type { NotificationRepository } from '../application/ports'
import type { Notification, NotificationKind } from '../domain/notification'
import { fromQuery } from '@/shared/infrastructure/postgrest'
import { toAppError } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { err, ok, okVoid, type Result } from '@/shared/kernel/result'

interface Row {
  id: string
  kind: NotificationKind
  title: string
  body: string
  link: string | null
  created_at: string
  read_at: string | null
}

const COLUMNS = 'id, kind, title, body, link, created_at, read_at'

export class SupabaseNotificationRepository implements NotificationRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(limit: number): Promise<Result<Notification[]>> {
    const rows = fromQuery(
      await this.client
        .from('notifications')
        .select(COLUMNS)
        .order('created_at', { ascending: false })
        .limit(limit)
        .returns<Row[]>(),
    )
    if (!rows.ok) return rows
    return ok(
      rows.value.map((row) => ({
        id: row.id,
        kind: row.kind,
        title: row.title,
        body: row.body,
        link: row.link,
        createdAt: row.created_at,
        readAt: row.read_at,
      })),
    )
  }

  async markRead(ids: readonly string[]): Promise<Result<void>> {
    if (ids.length === 0) return okVoid
    const { error } = await this.client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .in('id', [...ids])
      .is('read_at', null)
    return error ? err(toAppError(error)) : okVoid
  }

  async markAllRead(): Promise<Result<void>> {
    const { error } = await this.client
      .from('notifications')
      .update({ read_at: new Date().toISOString() })
      .is('read_at', null)
    return error ? err(toAppError(error)) : okVoid
  }

  async remove(id: string): Promise<Result<void>> {
    const { error } = await this.client.from('notifications').delete().eq('id', id)
    return error ? err(toAppError(error)) : okVoid
  }
}
