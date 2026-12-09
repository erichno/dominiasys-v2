// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AccessPage from './AccessPage'
import { PageTracker } from './PageTracker'
import { SiteAnalyticsProvider } from './SiteAnalyticsProvider'
import type { AccessReport } from '../domain/report'
import { createFakeSiteAnalytics, emptyReport } from '../testing/fakes'

let authStatus: 'anonymous' | 'authenticated' = 'anonymous'
vi.mock('@/features/access-control', () => ({
  useAuth: () => ({ state: { status: authStatus } }),
}))

const filled: AccessReport = {
  ...emptyReport(),
  current: { views: 300, visitors: 120, sessions: 150, bounced: 60, newVisitors: 90, contacts: 6 },
  previous: { views: 200, visitors: 100, sessions: 100, bounced: 50, newVisitors: 70, contacts: 3 },
  live: 2,
  daily: [
    { day: '2026-12-07', views: 40, visitors: 20, contacts: 0 },
    { day: '2026-12-08', views: 60, visitors: 30, contacts: 1 },
  ],
  pages: [
    { key: '/', views: 250, visitors: 110, sessions: 0 },
    { key: '/login', views: 30, visitors: 10, sessions: 0 },
  ],
  sources: [
    { key: 'direto', views: 0, visitors: 70, sessions: 80 },
    { key: 'google.com', views: 0, visitors: 40, sessions: 50 },
  ],
  campaigns: [{ key: 'lancamento', views: 0, visitors: 8, sessions: 9 }],
  devices: [
    { key: 'mobile', views: 0, visitors: 80, sessions: 0 },
    { key: 'desktop', views: 0, visitors: 40, sessions: 0 },
  ],
  browsers: [{ key: 'Chrome', views: 0, visitors: 90, sessions: 0 }],
  systems: [{ key: 'Android', views: 0, visitors: 60, sessions: 0 }],
  heat: [{ dow: 2, hour: 14, views: 25 }],
}

function renderPage(report: AccessReport | 'forbidden') {
  const fake = createFakeSiteAnalytics(report)
  render(
    <SiteAnalyticsProvider services={fake.services}>
      <MemoryRouter>
        <AccessPage />
      </MemoryRouter>
    </SiteAnalyticsProvider>,
  )
  return fake
}

describe('tela de Acessos', () => {
  it('mostra os números do período, com a variação contra o anterior', async () => {
    renderPage(filled)
    const kpis = await screen.findByRole('region', { name: 'Resumo do período' })
    expect(within(kpis).getByText('Visitantes').parentElement?.textContent).toContain('120')
    expect(within(kpis).getByText('Visitantes').parentElement?.textContent).toContain('+20%')
    expect(within(kpis).getByText('Conversão').parentElement?.textContent).toContain('5%')
    expect(screen.getByText('2 pessoas no site agora')).toBeTruthy()
    expect(screen.getByText('Página principal')).toBeTruthy()
    expect(screen.getByText('Direto (digitou o endereço ou salvou)')).toBeTruthy()
    expect(screen.getByText('lancamento')).toBeTruthy()
    expect(screen.getByText('Celular')).toBeTruthy()
  })

  it('"saíram na 1ª página" subindo é ruim e descendo é bom', async () => {
    renderPage({ ...filled, current: { ...filled.current, bounced: 90 } })
    const kpis = await screen.findByRole('region', { name: 'Resumo do período' })
    const bounce = within(kpis).getByText('Saíram na 1ª página').parentElement!
    expect(bounce.querySelector('.is-bad')).not.toBeNull()
  })

  it('trocar o período refaz a leitura com as datas novas', async () => {
    const fake = renderPage(filled)
    await screen.findByRole('region', { name: 'Resumo do período' })
    expect(fake.loads).toHaveLength(1)
    await userEvent.click(screen.getByRole('button', { name: '7 dias' }))
    await waitFor(() => expect(fake.loads).toHaveLength(2))
    const [a, b] = fake.loads
    expect(a!.to).toBe(b!.to)
    expect(a!.from < b!.from).toBe(true)
  })

  it('alterna para a tabela com os números de cada dia', async () => {
    renderPage(filled)
    await userEvent.click(await screen.findByRole('button', { name: 'Ver como tabela' }))
    const table = screen.getByRole('table')
    expect(within(table).getByText(/08\/12/)).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Ver gráfico' }))
    expect(screen.queryByRole('table')).toBeNull()
    expect(screen.getByRole('img', { name: /Visitantes e visualizações por dia/ })).toBeTruthy()
  })

  it('período sem visitas explica o que é contado', async () => {
    renderPage(emptyReport())
    await screen.findByText('Ainda não há visitas neste período')
    expect(screen.getByText('Ninguém no site agora')).toBeTruthy()
  })

  it('sem permissão, mostra a mensagem e deixa tentar de novo', async () => {
    renderPage('forbidden')
    await screen.findByText('Você não tem permissão para esta ação.')
    expect(screen.getByRole('button', { name: 'Tentar de novo' })).toBeTruthy()
  })
})

// O jsdom não conhece essa propriedade; o navegador de verdade tem.
const setDoNotTrack = (value: string | null) =>
  Object.defineProperty(navigator, 'doNotTrack', { value, configurable: true })

describe('rastreador de visitas', () => {
  beforeEach(() => {
    authStatus = 'anonymous'
    localStorage.clear()
    sessionStorage.clear()
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15',
    )
    setDoNotTrack(null)
  })
  afterEach(() => vi.restoreAllMocks())

  function track(path: string) {
    const fake = createFakeSiteAnalytics()
    render(
      <SiteAnalyticsProvider services={fake.services}>
        <MemoryRouter initialEntries={[path]}>
          <PageTracker />
        </MemoryRouter>
      </SiteAnalyticsProvider>,
    )
    return fake
  }

  it('conta a visita anônima à página principal, com origem da campanha', async () => {
    const fake = track('/?utm_source=Instagram&utm_campaign=lancamento')
    await waitFor(() => expect(fake.visits).toHaveLength(1))
    expect(fake.visits[0]).toMatchObject({
      path: '/',
      utm_source: 'Instagram',
      utm_campaign: 'lancamento',
      browser: 'Safari',
      os: 'macOS',
      device: 'desktop',
    })
    expect(fake.visits[0]!.visitor).toMatch(/^[a-f0-9]{32}$/)
    expect(localStorage.getItem('dominia:visitante')).toBe(fake.visits[0]!.visitor)
  })

  it('não conta a equipe logada nem páginas do painel', async () => {
    authStatus = 'authenticated'
    const logged = track('/')
    authStatus = 'anonymous'
    const panel = track('/painel/financas')
    await new Promise((r) => setTimeout(r, 20))
    expect(logged.visits).toHaveLength(0)
    expect(panel.visits).toHaveLength(0)
  })

  it('respeita o "não rastrear" do navegador', async () => {
    setDoNotTrack('1')
    const fake = track('/')
    await new Promise((r) => setTimeout(r, 20))
    expect(fake.visits).toHaveLength(0)
  })

  it('ignora robôs', async () => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Googlebot/2.1')
    const fake = track('/')
    await new Promise((r) => setTimeout(r, 20))
    expect(fake.visits).toHaveLength(0)
  })
})
