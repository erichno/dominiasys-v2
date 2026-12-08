import { describe, expect, it } from 'vitest'
import { safeLink, timeAgo, unreadCount, type Notification } from './notification'

const n = (readAt: string | null): Notification => ({
  id: 'x',
  kind: 'board_visit',
  title: 't',
  body: '',
  link: null,
  createdAt: '2026-12-05T10:00:00Z',
  readAt,
})

describe('notificações', () => {
  it('conta só as não lidas', () => {
    expect(unreadCount([n(null), n('2026-12-05T11:00:00Z'), n(null)])).toBe(2)
  })

  it('só segue caminhos internos do painel', () => {
    expect(safeLink('/painel/quadros/1?card=2')).toBe('/painel/quadros/1?card=2')
    for (const link of [
      null,
      'https://evil.com',
      '//evil.com',
      '/quadros/1',
      '/painel//evil',
      '/painel/\\x',
    ]) {
      expect(safeLink(link)).toBeNull()
    }
  })

  it('diz há quanto tempo', () => {
    const now = new Date('2026-12-05T12:00:00Z')
    expect(timeAgo('2026-12-05T11:59:40Z', now)).toBe('agora')
    expect(timeAgo('2026-12-05T11:55:00Z', now)).toBe('há 5 min')
    expect(timeAgo('2026-12-05T09:00:00Z', now)).toBe('há 3 h')
    expect(timeAgo('2026-12-04T09:00:00Z', now)).toBe('ontem')
    expect(timeAgo('nada', now)).toBe('')
  })
})
