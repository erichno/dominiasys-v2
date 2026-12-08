// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import CompanyPage from './CompanyPage'
import { CompanyProvider } from './CompanyProvider'
import { EMPTY_COMPANY } from '../domain/company'
import { fakeCompanyServices } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

function renderPage(level: 1 | 2 = 2) {
  const fake = fakeCompanyServices({ ...EMPTY_COMPANY, legalName: 'Domínia Teste Ltda' })
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('admin', { empresa: level })),
  })
  render(
    <AuthProvider services={access.services}>
      <CompanyProvider services={fake.services}>
        <MemoryRouter initialEntries={['/painel/empresa']}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/painel/empresa" element={<CompanyPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </CompanyProvider>
    </AuthProvider>,
  )
  return fake
}

describe('Dados da empresa', () => {
  it('mostra os dados e salva alterações normalizadas', async () => {
    const fake = renderPage()
    const name = await screen.findByLabelText('Razão social')
    expect(name).toHaveValue('Domínia Teste Ltda')

    await userEvent.type(screen.getByLabelText('CNPJ'), '11222333000181')
    await userEvent.type(screen.getByLabelText('Chave PIX'), '11222333000181')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    expect(await screen.findByText('Dados da empresa salvos.')).toBeInTheDocument()
    expect(fake.repository.profile).toMatchObject({ document: '11222333000181', pixKey: '11222333000181' })
  })

  it('recusa CNPJ inválido sem salvar', async () => {
    const fake = renderPage()
    await userEvent.type(await screen.findByLabelText('CNPJ'), '11222333000182')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    expect(await screen.findByText('CNPJ inválido. Confira os números.')).toBeInTheDocument()
    expect(fake.repository.profile.document).toBe('')
  })

  it('quem só vê não edita', async () => {
    renderPage(1)
    expect(await screen.findByLabelText('Razão social')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Salvar' })).not.toBeInTheDocument()
  })
})
