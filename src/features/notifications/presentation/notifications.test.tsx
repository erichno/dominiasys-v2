// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { NotificationsLink } from './NotificationsLink'
import NotificationsPage from './NotificationsPage'
import { NotificationsProvider } from './NotificationsProvider'
import { createFakeNotifications, notification } from '../testing/fakes'
import { AuthProvider } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

function renderAs(role: 'staff' | 'collaborator', items = [notification()]) {
  const fake = createFakeNotifications(items)
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext(role, { quadros: 2 })),
  })
  render(
    <AuthProvider services={access.services}>
      <NotificationsProvider services={fake.services}>
        <MemoryRouter initialEntries={['/painel/notificacoes']}>
          <NotificationsLink />
          <Routes>
            <Route path="/painel/notificacoes" element={<NotificationsPage />} />
            <Route path="/painel/quadros/:id" element={<p>Quadro aberto</p>} />
          </Routes>
        </MemoryRouter>
      </NotificationsProvider>
    </AuthProvider>,
  )
  return fake
}

describe('notificações', () => {
  it('lista os avisos e mostra o contador de não lidas no menu', async () => {
    renderAs('staff', [
      notification({ id: 'a', title: 'Ana comentou em #1 · Corrigir login' }),
      notification({ id: 'b', title: 'Beto entrou no quadro pela primeira vez', kind: 'board_visit' }),
      notification({ id: 'c', title: 'Já lida', readAt: '2026-12-05T11:00:00Z' }),
    ])
    expect(await screen.findByText('Ana comentou em #1 · Corrigir login')).toBeInTheDocument()
    expect(screen.getByText('Beto entrou no quadro pela primeira vez')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Notificações/ })).toHaveTextContent('2')
  })

  it('abrir um aviso o marca como lido e leva ao card', async () => {
    const fake = renderAs('staff')
    await userEvent.click(await screen.findByRole('link', { name: 'Ana comentou em #1 · Corrigir login' }))
    expect(await screen.findByText('Quadro aberto')).toBeInTheDocument()
    await waitFor(() => expect(fake.repository.calls).toContain('markRead:n1'))
  })

  it('marca todas como lidas e some o contador', async () => {
    const fake = renderAs('staff', [notification({ id: 'a' }), notification({ id: 'b' })])
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar todas como lidas' }))
    await waitFor(() => expect(fake.repository.calls).toContain('markAllRead'))
    expect(screen.queryByRole('button', { name: 'Marcar todas como lidas' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Notificações/ })).queryByLabelText(/não lida/)).toBeNull()
  })

  it('apaga um aviso', async () => {
    const fake = renderAs('staff')
    await userEvent.click(await screen.findByRole('button', { name: /Apagar: Ana comentou/ }))
    await waitFor(() => expect(fake.repository.calls).toContain('remove:n1'))
    expect(await screen.findByText('Nenhuma notificação')).toBeInTheDocument()
  })

  it('volta ao que o servidor tem quando ele recusa a ação', async () => {
    const fake = renderAs('staff')
    await screen.findByText('Ana comentou em #1 · Corrigir login')
    fake.repository.fail = true
    await userEvent.click(screen.getByRole('button', { name: 'Marcar todas como lidas' }))
    await waitFor(() =>
      expect(fake.repository.calls.filter((call) => call.startsWith('list')).length).toBe(2),
    )
  })

  it('o convidado de um quadro não carrega notificações', async () => {
    const fake = renderAs('collaborator')
    await screen.findByText('Nenhuma notificação')
    expect(fake.repository.calls).toEqual([])
  })

  it('só segue links internos do painel', async () => {
    renderAs('staff', [notification({ id: 'x', link: 'https://evil.com', title: 'Link estranho' })])
    expect(await screen.findByText('Link estranho')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Link estranho' })).not.toBeInTheDocument()
  })
})
