// @vitest-environment jsdom
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { lazy } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DashboardPage } from './DashboardPage'
import { defineFeature } from '@/shared/kernel/feature-manifest'
import { setValuesHidden, useValuesPrivacy } from '@/shared/kernel/privacy'

vi.mock('@/features/access-control', () => ({
  displayName: () => 'Erich Noronha',
  useAccess: () => ({ profile: { role: 'admin' }, policy: { can: () => true } }),
}))

function Valor() {
  const { mask } = useValuesPrivacy()
  return <p>{mask('R$ 1.250,00')}</p>
}

const withNumbers = defineFeature({
  key: 'financas',
  label: 'Finanças',
  description: '',
  navGroup: 'Teste',
  nav: [{ to: '/painel/financas', label: 'Finanças' }],
  routes: [],
  home: [{ id: 'valor', slot: 'kpi', component: lazy(async () => ({ default: Valor })) }],
})
const withoutNumbers = defineFeature({
  key: 'clientes',
  label: 'Clientes',
  description: '',
  navGroup: 'Teste',
  nav: [{ to: '/painel/clientes', label: 'Clientes' }],
  routes: [],
})

afterEach(() => act(() => setValuesHidden(false)))

describe('início do painel — ocultar valores', () => {
  it('o olho esconde e mostra os valores da home', async () => {
    render(
      <MemoryRouter>
        <DashboardPage manifests={[withNumbers]} />
      </MemoryRouter>,
    )
    expect(await screen.findByText('R$ 1.250,00')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Ocultar valores' }))
    expect(screen.queryByText('R$ 1.250,00')).toBeNull()
    expect(screen.getByText('R$ ••••••')).toBeTruthy()
    const eye = screen.getByRole('button', { name: 'Mostrar valores' })
    expect(eye.getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(eye)
    expect(screen.getByText('R$ 1.250,00')).toBeTruthy()
  })

  it('sem blocos de números na home, não há o que ocultar e o botão não aparece', () => {
    render(
      <MemoryRouter>
        <DashboardPage manifests={[withoutNumbers]} />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('button', { name: /valores/ })).toBeNull()
  })
})
