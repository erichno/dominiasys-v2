// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClientPage from './ClientPage'
import ClientsPage from './ClientsPage'
import { ClientsProvider } from './ClientsProvider'
import { client, contact, createFakeClients } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

const CLIENTS = [
  client({
    id: 'c1',
    name: 'Acme Ltda',
    document: '11222333000181',
    email: 'contato@acme.com',
    city: 'Curitiba',
    state: 'PR',
  }),
  client({ id: 'c2', name: 'Beta Tech', stage: 'lead' }),
  client({ id: 'c3', name: 'Antiga SA', stage: 'inativo', archived: true }),
]

function renderAt(path: string, level: 1 | 2 = 2) {
  const fake = createFakeClients(CLIENTS, [contact({ clientId: 'c1' })])
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { clientes: level, propostas: 1 })),
  })
  render(
    <AuthProvider services={access.services}>
      <ClientsProvider services={fake.services}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/painel/clientes" element={<ClientsPage />} />
              <Route path="/painel/clientes/:id" element={<ClientPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ClientsProvider>
    </AuthProvider>,
  )
  return fake
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('lista de clientes', () => {
  it('mostra os clientes ativos, com documento formatado, e esconde os arquivados', async () => {
    renderAt('/painel/clientes')
    expect(await screen.findByRole('link', { name: 'Acme Ltda' })).toBeInTheDocument()
    expect(screen.getByText('11.222.333/0001-81')).toBeInTheDocument()
    expect(screen.getByText('Curitiba/PR')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Antiga SA' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByLabelText('Mostrar arquivados'))
    expect(screen.getByRole('link', { name: 'Antiga SA' })).toBeInTheDocument()
  })

  it('busca por nome e filtra por situação', async () => {
    renderAt('/painel/clientes')
    await screen.findByRole('link', { name: 'Acme Ltda' })
    await userEvent.type(screen.getByLabelText('Buscar'), 'beta')
    expect(screen.queryByRole('link', { name: 'Acme Ltda' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Beta Tech' })).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Buscar'))
    await userEvent.selectOptions(screen.getByLabelText('Situação'), 'lead')
    expect(screen.getByRole('link', { name: 'Beta Tech' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Acme Ltda' })).not.toBeInTheDocument()
  })

  it('quem só vê não cadastra', async () => {
    renderAt('/painel/clientes', 1)
    await screen.findByRole('link', { name: 'Acme Ltda' })
    expect(screen.queryByRole('button', { name: 'Novo cliente' })).not.toBeInTheDocument()
  })

  it('cadastra: valida antes de enviar e abre a ficha', async () => {
    const fake = renderAt('/painel/clientes')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo cliente' }))
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }))
    expect(await screen.findByText('Informe o nome do cliente.')).toBeInTheDocument()
    expect(fake.clients.calls).not.toContain('create:')

    await userEvent.type(screen.getByLabelText('Razão social ou nome fantasia'), 'Nova Empresa')
    await userEvent.type(screen.getByLabelText('CNPJ'), '11222333000182')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }))
    expect(await screen.findByText(/CPF ou CNPJ inválido/)).toBeInTheDocument()

    await userEvent.clear(screen.getByLabelText('CNPJ'))
    await userEvent.type(screen.getByLabelText('CNPJ'), '11222333000181')
    await userEvent.click(screen.getByRole('button', { name: 'Cadastrar cliente' }))
    await waitFor(() => expect(fake.clients.calls).toContain('create:Nova Empresa'))
  })
})

describe('ficha do cliente', () => {
  it('mostra os dados e os contatos e salva alterações', async () => {
    const fake = renderAt('/painel/clientes/c1')
    expect(await screen.findByRole('heading', { name: 'Acme Ltda' })).toBeInTheDocument()
    expect(screen.getByText('Ana Souza')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver propostas' })).toHaveAttribute(
      'href',
      '/painel/propostas?cliente=c1',
    )
    expect(screen.queryByRole('link', { name: 'Ver contratos' })).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Segmento'), 'Varejo')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }))
    expect(await screen.findByText('Cliente salvo.')).toBeInTheDocument()
    expect(fake.clients.calls).toContain('update:c1:Acme Ltda')
  })

  it('quem só vê tem os campos travados e sem botões de edição', async () => {
    renderAt('/painel/clientes/c1', 1)
    await screen.findByRole('heading', { name: 'Acme Ltda' })
    expect(screen.getByLabelText('Segmento')).toBeDisabled()
    expect(screen.queryByRole('button', { name: 'Salvar alterações' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Arquivar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Remover/ })).not.toBeInTheDocument()
  })

  it('arquiva com confirmação', async () => {
    const fake = renderAt('/painel/clientes/c1')
    await userEvent.click(await screen.findByRole('button', { name: 'Arquivar' }))
    await waitFor(() => expect(fake.clients.calls).toContain('setArchived:c1:true'))
  })

  it('adiciona e remove contatos', async () => {
    const fake = renderAt('/painel/clientes/c1')
    await screen.findByText('Ana Souza')
    const summary = screen.getByText('Adicionar contato', { selector: 'summary' })
    await userEvent.click(summary)
    const form = summary.closest('details') as HTMLElement
    await userEvent.type(within(form).getByLabelText('Nome'), 'Bruno Lima')
    await userEvent.click(within(form).getByRole('button', { name: 'Adicionar contato' }))
    await waitFor(() => expect(fake.clients.calls).toContain('addContact:c1:Bruno Lima'))

    await userEvent.click(screen.getByRole('button', { name: 'Remover Ana Souza' }))
    await waitFor(() => expect(fake.clients.calls).toContain('removeContact:contact-1'))
  })

  it('cliente que não existe mostra o erro e um caminho de volta', async () => {
    renderAt('/painel/clientes/nada')
    expect(await screen.findByText('Cliente não encontrado.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Voltar para clientes/ })).toBeInTheDocument()
  })
})
