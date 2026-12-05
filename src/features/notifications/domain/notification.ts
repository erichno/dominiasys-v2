export type NotificationKind = 'board_visit' | 'card_comment'

export interface Notification {
  readonly id: string
  readonly kind: NotificationKind
  readonly title: string
  readonly body: string
  /** Caminho interno para abrir o que aconteceu (montado pelo banco). */
  readonly link: string | null
  readonly createdAt: string
  readonly readAt: string | null
}

export const isUnread = (notification: Notification): boolean => notification.readAt === null

export const unreadCount = (list: readonly Notification[]): number => list.filter(isUnread).length

/** O link vem do banco, mas só caminhos internos do painel são seguidos (nunca outro site). */
export const safeLink = (link: string | null): string | null =>
  link !== null && link.startsWith('/painel/') && !link.includes('//') && !link.includes('\\') ? link : null

/** "agora", "há 5 min", "há 3 h", "ontem" ou a data — o que importa numa lista de avisos é o quão recente. */
export function timeAgo(iso: string, now: Date): string {
  const then = new Date(iso)
  if (Number.isNaN(then.getTime())) return ''
  const minutes = Math.floor((now.getTime() - then.getTime()) / 60_000)
  if (minutes < 1) return 'agora'
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `há ${hours} h`
  const days = Math.floor(hours / 24)
  if (days === 1) return 'ontem'
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(then)
}
