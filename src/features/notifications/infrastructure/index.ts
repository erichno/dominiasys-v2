import { createNotificationUseCases } from '../application/notification-use-cases'
import type { NotificationsServices } from '../application/services'
import { SupabaseNotificationRepository } from './supabase-notification-repository'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Monta os casos de uso das notificações sobre o Supabase. Chamado só pela raiz de composição (src/app). */
export function createSupabaseNotifications(client: SupabaseClient): NotificationsServices {
  return {
    notifications: createNotificationUseCases({ notifications: new SupabaseNotificationRepository(client) }),
  }
}
