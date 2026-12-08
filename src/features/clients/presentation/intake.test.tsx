// @vitest-environment jsdom
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import ClientsPage from './ClientsPage'
import { ClientsProvider } from './ClientsProvider'
import IntakeFormPage from './IntakeFormPage'
import IntakesPage from './IntakesPage'
import { client, createFakeClients, intake } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

function renderPublic(fake = createFakeClients()) {
  // Sem sessão: a página é pública.
  const access = fakeServices({ auth: new FakeAuthGateway(null) })
  render(
    <AuthProvider services={access.services}>
      <ClientsProvider services={fake.services}>
        <MemoryRouter initialEntries={['/ficha-cadastral']}>
          <Routes>
            <Route path="/ficha-cadastral" element={<IntakeFormPage />} />
          </Routes>
        </MemoryRouter>
      </ClientsProvider>
    </AuthProvider>,
  )
  return fake
}

function renderQueue(path: string, intakes = [intake()], level: 1 | 2 = 2) {
  const fake = createFakeClients([client()], [], intakes)
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('admin', { clientes: level })),
  })
  render(
    <AuthProvider services={access.services}>
      <ClientsProvider services={fake.services}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/painel/clientes" element={<ClientsPage />} />
              <Route path="/painel/clientes/fichas" element={<IntakesPage />} />
              <Route path="/painel/clientes/:id" element={<p>Ficha do cliente</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ClientsProvider>
    </AuthProvider>,
  )
  return fake
}

describe('ficha pública', () => {
  it('valida, envia e agradece', async () => {
    const fake = renderPublic()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }))
    expect(await screen.findByText('Informe a razão social.')).toBeInTheDocument()
    expect(fake.intake.submitted).toHaveLength(0)

    await userEvent.type(screen.getByLabelText('Razão social *'), 'Marketing Exemplo Ltda')
    await userEvent.type(screen.getByLabelText('CNPJ *'), '11222333000181')
    await userEvent.type(screen.getByLabelText('E-mail *'), 'contato@exemplo.com')
    await userEvent.type(screen.getByLabelText('Nome completo *'), 'Maria Exemplo')
    await userEvent.type(screen.getByLabelText('CPF *'), '52998224725')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }))

    expect(await screen.findByText('Recebemos seus dados')).toBeInTheDocument()
    expect(fake.intake.submitted[0]).toMatchObject({
      draft: { name: 'Marketing Exemplo Ltda', document: '11222333000181', repDocument: '52998224725' },
      honeypot: '',
    })
  })

  it('mostra o motivo quando o servidor recusa', async () => {
    const fake = createFakeClients()
    fake.intake.fail = true
    renderPublic(fake)
    await userEvent.type(screen.getByLabelText('Razão social *'), 'Marketing Exemplo Ltda')
    await userEvent.type(screen.getByLabelText('CNPJ *'), '11222333000181')
    await userEvent.type(screen.getByLabelText('E-mail *'), 'contato@exemplo.com')
    await userEvent.type(screen.getByLabelText('Nome completo *'), 'Maria Exemplo')
    await userEvent.type(screen.getByLabelText('CPF *'), '52998224725')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }))
    expect(await screen.findByText('Muitos envios no momento.')).toBeInTheDocument()
  })

  it('o campo-armadilha, se preenchido (robô), vai junto para o servidor descartar', async () => {
    const fake = renderPublic()
    await userEvent.type(screen.getByLabelText('Razão social *'), 'Robô SA')
    await userEvent.type(screen.getByLabelText('CNPJ *'), '11222333000181')
    await userEvent.type(screen.getByLabelText('E-mail *'), 'bot@exemplo.com')
    await userEvent.type(screen.getByLabelText('Nome completo *'), 'Bot')
    await userEvent.type(screen.getByLabelText('CPF *'), '52998224725')
    await userEvent.type(screen.getByLabelText('Não preencha este campo'), 'http://spam')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar ficha' }))
    expect(fake.intake.submitted[0]?.honeypot).toBe('http://spam')
  })

  it('pessoa física não pede representante legal', async () => {
    renderPublic()
    expect(screen.getByText('Representante legal')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Você é'), 'pessoa')
    expect(screen.queryByText('Representante legal')).not.toBeInTheDocument()
    expect(screen.getByLabelText('CPF *')).toBeInTheDocument()
  })
})

describe('fila de fichas', () => {
  it('lista a pendente com os dados e converte em cliente', async () => {
    const fake = renderQueue('/painel/clientes/fichas', [
      intake({ street: 'Rua das Flores', streetNumber: '249', city: 'São José dos Campos', state: 'SP' }),
    ])
    expect(await screen.findByRole('heading', { name: 'Marketing Exemplo Ltda' })).toBeInTheDocument()
    expect(screen.getByText(/Rua das Flores, nº 249/)).toBeInTheDocument()
    expect(screen.getByText(/Maria Exemplo, CPF 529\.982\.247-25/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Converter em cliente' }))
    expect(await screen.findByText('Ficha do cliente')).toBeInTheDocument()
    expect(fake.intake.calls).toEqual(['convert:intake-1'])
  })

  it('contato do site: mostra a origem, o interesse e a mensagem, sem CNPJ vazio', async () => {
    renderQueue('/painel/clientes/fichas', [
      intake({
        source: 'site',
        interest: 'Solutions',
        name: 'Ana Souza',
        document: '',
        email: 'ana@exemplo.com',
        phone: '11999990000',
        message: 'Quero automatizar o atendimento.',
      }),
    ])
    expect(await screen.findByRole('heading', { name: 'Ana Souza' })).toBeInTheDocument()
    expect(screen.getByText('Contato pelo site')).toBeInTheDocument()
    expect(screen.getByText('ana@exemplo.com · 11999990000')).toBeInTheDocument()
    expect(screen.getByText('Solutions')).toBeInTheDocument()
    expect(screen.getByText('Mensagem')).toBeInTheDocument()
    expect(screen.getByText('Quero automatizar o atendimento.')).toBeInTheDocument()
  })

  it('descarta com motivo', async () => {
    const fake = renderQueue('/painel/clientes/fichas')
    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }))
    await userEvent.type(screen.getByLabelText('Motivo (opcional)'), 'Duplicada')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar descarte' }))
    expect(await screen.findByText('Nada pendente')).toBeInTheDocument()
    expect(fake.intake.calls).toEqual(['discard:intake-1:Duplicada'])
    const handled = screen.getByText(/Já tratadas \(1\)/)
    expect(handled).toBeInTheDocument()
    expect(within(handled.closest('details') as HTMLElement).getByText('Descartada')).toBeInTheDocument()
  })

  it('a lista de clientes avisa quantas fichas esperam revisão', async () => {
    renderQueue('/painel/clientes', [
      intake(),
      intake({ id: 'i2' }),
      intake({ id: 'i3', status: 'descartada' }),
    ])
    expect(await screen.findByRole('link', { name: 'Fichas e contatos (2)' })).toBeInTheDocument()
  })

  it('quem só vê clientes não tem o atalho das fichas', async () => {
    renderQueue('/painel/clientes', [intake()], 1)
    await screen.findByRole('link', { name: 'Acme Ltda' })
    expect(screen.queryByRole('link', { name: /Fichas e contatos/ })).not.toBeInTheDocument()
  })
})
