// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { RequireAudience } from './RequireAudience'
import { AuthProvider } from './AuthProvider'
import { ProtectedRoute } from './ProtectedRoute'
import { accessContext, FakeAccessRepository, FakeAuthGateway, fakeServices, session } from '../testing/fakes'

function renderAt(path: string, role: 'staff' | 'collaborator') {
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext(role)),
  })
  render(
    <AuthProvider services={access.services}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route
              path="/painel"
              element={
                <RequireAudience audience="team">
                  <p>Painel da equipe</p>
                </RequireAudience>
              }
            />
            <Route
              path="/quadros"
              element={
                <RequireAudience audience="guest">
                  <p>Quadros do convidado</p>
                </RequireAudience>
              }
            />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
}

describe('RequireAudience', () => {
  it('a equipe abre o painel', async () => {
    renderAt('/painel', 'staff')
    expect(await screen.findByText('Painel da equipe')).toBeInTheDocument()
  })

  it('o convidado que tenta o painel é levado aos quadros dele', async () => {
    renderAt('/painel', 'collaborator')
    expect(await screen.findByText('Quadros do convidado')).toBeInTheDocument()
  })

  it('o convidado abre a área dele', async () => {
    renderAt('/quadros', 'collaborator')
    expect(await screen.findByText('Quadros do convidado')).toBeInTheDocument()
  })

  it('a equipe que cai em /quadros é levada ao painel', async () => {
    renderAt('/quadros', 'staff')
    expect(await screen.findByText('Painel da equipe')).toBeInTheDocument()
  })
})
