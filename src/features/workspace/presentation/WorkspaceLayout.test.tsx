// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { WorkspaceLayout } from './WorkspaceLayout'
import { defineFeature } from '@/shared/kernel/feature-manifest'

vi.mock('@/features/access-control', () => ({
  PANEL_HOME: '/painel',
  ROLE_LABELS: { superadmin: 'Superadmin' },
  displayName: () => 'Super Admin',
  useAccess: () => ({ profile: { role: 'superadmin' }, policy: { can: () => true } }),
  useAuth: () => ({ signOut: vi.fn() }),
}))

const clients = defineFeature({
  key: 'clientes',
  label: 'Clientes',
  description: '',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/clientes', label: 'Clientes' }],
  routes: [],
})

function renderShell() {
  render(
    <MemoryRouter initialEntries={['/painel']}>
      <Routes>
        <Route path="/painel" element={<WorkspaceLayout manifests={[clients]} />}>
          <Route index element={<p>Início do painel</p>} />
          <Route path="clientes" element={<p>Página de clientes</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  )
  return screen.getByRole('button', { name: 'Menu' })
}

describe('menu do painel no celular', () => {
  it('abre como gaveta, leva o foco para ela e trava a rolagem da página', async () => {
    const toggle = renderShell()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(document.getElementById('workspace-menu')).toHaveFocus()
    expect(document.body.style.overflow).toBe('hidden')
  })

  it('fecha ao navegar e devolve rolagem e foco', async () => {
    const toggle = renderShell()
    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('link', { name: 'Clientes' }))
    expect(await screen.findByText('Página de clientes')).toBeInTheDocument()
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    expect(document.body.style.overflow).toBe('')
    expect(toggle).toHaveFocus()
  })

  it('fecha com Esc, com "Fechar" e tocando fora', async () => {
    const toggle = renderShell()
    await userEvent.click(toggle)
    await userEvent.keyboard('{Escape}')
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    await userEvent.click(screen.getByRole('button', { name: 'Fechar' }))
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await userEvent.click(toggle)
    await userEvent.click(document.querySelector('.workspace__backdrop') as HTMLElement)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })
})
