import { describe, expect, it } from 'vitest'
import { createFakeSiteAnalytics, emptyReport } from '../testing/fakes'
import type { VisitEvent } from '../domain/visit'

const visit: VisitEvent = {
  visitor: 'abcdefgh12345678',
  session: 'sessao12345678',
  path: '/',
  referrer: '',
  utm_source: '',
  utm_medium: '',
  utm_campaign: '',
  device: 'desktop',
  browser: 'Chrome',
  os: 'macOS',
  language: 'pt-BR',
}

describe('casos de uso de acessos', () => {
  it('grava a visita', async () => {
    const fake = createFakeSiteAnalytics()
    await fake.services.analytics.track(visit)
    expect(fake.visits).toEqual([visit])
  })

  it('falha ao gravar não atrapalha a página (não levanta erro)', async () => {
    const fake = createFakeSiteAnalytics()
    fake.failRecordings()
    await expect(fake.services.analytics.track(visit)).resolves.toBeUndefined()
  })

  it('recusa período inválido sem ir ao banco', async () => {
    const fake = createFakeSiteAnalytics(emptyReport())
    const result = await fake.services.analytics.report('2026-12-10', '2026-12-01')
    expect(result.ok).toBe(false)
    expect(fake.loads).toHaveLength(0)
  })

  it('devolve o relatório do período', async () => {
    const fake = createFakeSiteAnalytics(emptyReport())
    const result = await fake.services.analytics.report('2026-12-01', '2026-12-07')
    expect(result.ok && result.value.from).toBe('2026-12-01')
    expect(fake.loads).toEqual([{ from: '2026-12-01', to: '2026-12-07' }])
  })
})
