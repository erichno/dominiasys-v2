// @vitest-environment jsdom
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProposalPage from './ProposalPage'
import ProposalsPage from './ProposalsPage'
import { ProposalsProvider } from './ProposalsProvider'
import { clientOption, createFakeProposals, item, proposal } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

const CLIENTS = [clientOption(), clientOption({ id: 'client-2', name: 'Beta Tech' })]
const PROPOSALS = [
  proposal({
    id: 'p1',
    number: 1,
    title: 'Portal do cliente',
    items: [item({ unitCents: 500000 }), item({ billing: 'mensal', unitCents: 90000 })],
  }),
  proposal({
    id: 'p2',
    number: 2,
    title: 'Treinamento de IA',
    clientId: 'client-2',
    status: 'enviada',
    items: [item({ line: 'academy' })],
  }),
  proposal({
    id: 'p3',
    number: 3,
    title: 'Auditoria',
    status: 'aprovada',
    items: [item({ line: 'consulting' })],
  }),
]

function renderAt(path: string, level: 1 | 2 = 2, proposals = PROPOSALS) {
  const fake = createFakeProposals(proposals, CLIENTS)
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { propostas: level, contratos: 2 })),
  })
  render(
    <AuthProvider services={access.services}>
      <ProposalsProvider services={fake.services}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/painel/propostas" element={<ProposalsPage />} />
              <Route path="/painel/propostas/nova" element={<ProposalPage />} />
              <Route path="/painel/propostas/:id" element={<ProposalPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </ProposalsProvider>
    </AuthProvider>,
  )
  return fake
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('lista de propostas', () => {
  it('mostra número, cliente, valores e situação', async () => {
    renderAt('/painel/propostas')
    expect(await screen.findByRole('link', { name: 'Portal do cliente' })).toBeInTheDocument()
    expect(screen.getByText('PROP-0001')).toBeInTheDocument()
    expect(screen.getAllByText('R$ 5.000,00')).toHaveLength(3)
    expect(screen.getByText('+ R$ 900,00/mês')).toBeInTheDocument()
    expect(screen.getByText('Aprovada', { selector: '.ds-badge' })).toBeInTheDocument()
  })

  it('filtra por situação, por cliente e por texto', async () => {
    renderAt('/painel/propostas')
    await screen.findByRole('link', { name: 'Portal do cliente' })
    await userEvent.selectOptions(screen.getByLabelText('Situação'), 'enviada')
    expect(screen.queryByRole('link', { name: 'Portal do cliente' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Treinamento de IA' })).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('Situação'), '')
    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'client-2')
    expect(screen.getAllByRole('link', { name: /Treinamento|Portal|Auditoria/ })).toHaveLength(1)

    await userEvent.selectOptions(screen.getByLabelText('Cliente'), '')
    await userEvent.type(screen.getByLabelText('Buscar'), 'audit')
    expect(screen.getByRole('link', { name: 'Auditoria' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Portal do cliente' })).not.toBeInTheDocument()
  })

  it('o filtro de cliente pode vir da URL', async () => {
    renderAt('/painel/propostas?cliente=client-2')
    expect(await screen.findByRole('link', { name: 'Treinamento de IA' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Portal do cliente' })).not.toBeInTheDocument()
  })

  it('quem só vê não cria', async () => {
    renderAt('/painel/propostas', 1)
    await screen.findByRole('link', { name: 'Portal do cliente' })
    expect(screen.queryByRole('button', { name: 'Nova proposta' })).not.toBeInTheDocument()
  })
})

describe('nova proposta', () => {
  it('valida na tela, salva e abre a proposta', async () => {
    const fake = renderAt('/painel/propostas/nova')
    await screen.findByRole('heading', { name: 'Nova proposta' })
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    expect(await screen.findByText('Escolha o cliente da proposta.')).toBeInTheDocument()
    expect(fake.proposals.calls).toEqual([])

    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'client-1')
    await userEvent.type(screen.getByLabelText('Título'), 'Portal')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar item' }))
    await userEvent.type(screen.getByLabelText('Nome do item 1'), 'Desenvolvimento')
    await userEvent.type(screen.getByLabelText('Valor unitário (item 1)'), '1.500,00')
    expect(screen.getAllByText('R$ 1.500,00').length).toBeGreaterThan(0)

    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('save:new:Portal:1'))
  })

  it('valor inválido no item aponta o item', async () => {
    renderAt('/painel/propostas/nova')
    await userEvent.selectOptions(await screen.findByLabelText('Cliente'), 'client-1')
    await userEvent.type(screen.getByLabelText('Título'), 'Portal')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar item' }))
    await userEvent.type(screen.getByLabelText('Nome do item 1'), 'X')
    await userEvent.type(screen.getByLabelText('Valor unitário (item 1)'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    expect(await screen.findByText('Item 1: Valor unitário inválido.')).toBeInTheDocument()
  })

  it('não cria duas vezes se o envio falhar depois de salvar', async () => {
    const fake = renderAt('/painel/propostas/nova')
    await userEvent.selectOptions(await screen.findByLabelText('Cliente'), 'client-1')
    await userEvent.type(screen.getByLabelText('Título'), 'Portal')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e enviar' }))
    // sem itens: salvou o rascunho, mas o envio é recusado
    expect(await screen.findByText(/Proposta salva como rascunho, mas não enviada/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('save:prop-new-1:Portal:0'))
    expect(fake.proposals.calls.filter((c) => c.startsWith('save:new'))).toHaveLength(1)
  })
})

describe('proposta existente', () => {
  it('rascunho abre no editor, com salvar, enviar e excluir', async () => {
    const fake = renderAt('/painel/propostas/p1')
    expect(await screen.findByRole('button', { name: 'Salvar e enviar' })).toBeInTheDocument()
    expect(screen.getByLabelText('Título')).toHaveValue('Portal do cliente')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar e enviar' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('setStatus:p1:enviada:'))
    await userEvent.click(screen.getByRole('button', { name: 'Excluir rascunho' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('remove:p1'))
  })

  it('enviada vira documento e permite registrar a decisão do cliente', async () => {
    const fake = renderAt('/painel/propostas/p2')
    expect(await screen.findByRole('article', { name: 'Proposta PROP-0002' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Título')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Anotação (opcional)'), 'Aceita por e-mail')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar aprovação' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('setStatus:p2:aprovada:Aceita por e-mail'))
  })

  it('aprovada oferece gerar o contrato', async () => {
    renderAt('/painel/propostas/p3')
    expect(await screen.findByRole('link', { name: /Gerar contrato/ })).toHaveAttribute(
      'href',
      '/painel/contratos/novo?proposta=p3',
    )
    expect(screen.queryByRole('button', { name: /Registrar/ })).not.toBeInTheDocument()
  })

  it('quem só vê enxerga o documento, sem ações de edição', async () => {
    renderAt('/painel/propostas/p1', 1)
    expect(await screen.findByRole('article', { name: 'Proposta PROP-0001' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Excluir rascunho' })).not.toBeInTheDocument()
  })

  it('proposta inexistente mostra o erro e o caminho de volta', async () => {
    renderAt('/painel/propostas/nada')
    expect(await screen.findByText('Proposta não encontrada.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Voltar para propostas/ })).toBeInTheDocument()
  })
})
