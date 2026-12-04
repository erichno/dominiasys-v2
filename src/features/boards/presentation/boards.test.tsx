// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import BoardPage from './BoardPage'
import BoardsPage from './BoardsPage'
import { BoardsProvider } from './BoardsProvider'
import { board, boardData, card, createFakeBoards, person } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import {
  accessContext,
  FakeAccessRepository,
  FakeAuthGateway,
  fakeServices,
  session,
} from '@/features/access-control/testing/fakes'

const DATA = boardData({
  board: board({ title: 'Produto' }),
  cards: [
    card({ id: 'c1', number: 1, title: 'Corrigir login', columnId: 'col-1', position: 1024 }),
    card({
      id: 'c2',
      number: 2,
      title: 'Desenhar home',
      columnId: 'col-1',
      position: 2048,
      type: 'bug',
      priority: 'urgent',
    }),
    card({
      id: 'c3',
      number: 3,
      title: 'Publicar versão',
      columnId: 'col-2',
      position: 1024,
      completedAt: '2026-12-01T10:00:00Z',
    }),
  ],
})

function renderAt(path: string, level: 1 | 2 = 2, data = DATA) {
  const fake = createFakeBoards(data, [person('user-1', 'Maria Souza'), person('u2', 'João Lima')])
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { quadros: level })),
  })
  render(
    <AuthProvider services={access.services}>
      <BoardsProvider services={fake.services}>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route element={<ProtectedRoute />}>
              <Route path="/painel/quadros" element={<BoardsPage />} />
              <Route path="/painel/quadros/:id" element={<BoardPage />} />
            </Route>
          </Routes>
        </MemoryRouter>
      </BoardsProvider>
    </AuthProvider>,
  )
  return fake
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('lista de quadros', () => {
  it('mostra os quadros com o andamento e deixa quem edita criar e arquivar', async () => {
    renderAt('/painel/quadros')
    expect(await screen.findByRole('link', { name: 'Produto' })).toBeInTheDocument()
    expect(screen.getByText('1 de 3 concluídos')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Novo quadro' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Arquivar Produto' })).toBeInTheDocument()
  })

  it('quem só vê não cria nem arquiva', async () => {
    renderAt('/painel/quadros', 1)
    await screen.findByRole('link', { name: 'Produto' })
    expect(screen.queryByRole('button', { name: 'Novo quadro' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Arquivar/ })).not.toBeInTheDocument()
  })

  it('cria o quadro com as colunas do tipo e abre o quadro', async () => {
    const fake = renderAt('/painel/quadros')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo quadro' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar quadro' }))
    expect(await screen.findByText('Informe o nome do quadro.')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Nome'), 'Roadmap')
    await userEvent.click(screen.getByRole('button', { name: 'Criar quadro' }))
    await waitFor(() =>
      expect(fake.boards.calls).toContain('createBoard:Roadmap:A fazer|Em andamento|Concluído'),
    )
    expect(await screen.findByRole('heading', { name: 'Produto' })).toBeInTheDocument() // abriu /painel/quadros/board-1
  })

  it('arquivar pede confirmação e recarrega', async () => {
    const fake = renderAt('/painel/quadros')
    await userEvent.click(await screen.findByRole('button', { name: 'Arquivar Produto' }))
    await waitFor(() => expect(fake.boards.calls).toContain('archiveBoard:board-1'))
  })
})

describe('tela do quadro', () => {
  it('mostra colunas e cards', async () => {
    renderAt('/painel/quadros/board-1')
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    expect(within(todo).getByText('Corrigir login')).toBeInTheDocument()
    expect(within(todo).getByText('Urgente')).toBeInTheDocument()
    const done = screen.getByRole('region', { name: 'Coluna Concluído' })
    expect(within(done).getByText('Publicar versão')).toBeInTheDocument()
  })

  it('adiciona um card no fim da coluna', async () => {
    const fake = renderAt('/painel/quadros/board-1')
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    await userEvent.click(within(todo).getByRole('button', { name: '+ Adicionar card' }))
    await userEvent.type(within(todo).getByLabelText('Título do card'), '  Revisar deploy {Enter}')
    expect(await within(todo).findByText('Revisar deploy')).toBeInTheDocument()
    expect(fake.cards.calls).toEqual(['createCard:Revisar deploy:col-1:3072:tarefa:null'])
  })

  it('Enter repetido durante o envio não cria dois cards', async () => {
    const fake = renderAt('/painel/quadros/board-1')
    let sent = 0
    let finish: () => void = () => {}
    const create = fake.cards.createCard.bind(fake.cards)
    fake.cards.createCard = (input) => {
      sent += 1
      return new Promise((resolve) => {
        finish = () => resolve(create(input))
      })
    }
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    await userEvent.click(within(todo).getByRole('button', { name: '+ Adicionar card' }))
    await userEvent.type(within(todo).getByLabelText('Título do card'), 'Único{Enter}{Enter}{Enter}')
    expect(sent).toBe(1)
    finish()
    expect(await within(todo).findByRole('button', { name: /Único/ })).toBeInTheDocument()
  })

  it('quem só vê não tem como editar', async () => {
    renderAt('/painel/quadros/board-1', 1)
    await screen.findByRole('region', { name: 'Coluna A fazer' })
    expect(screen.queryByRole('button', { name: '+ Adicionar card' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '+ Nova coluna' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Configurações' })).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/Opções da coluna/)).not.toBeInTheDocument()
    // Quem só vê abre o card normalmente: ele não pode ser anunciado como "desabilitado".
    expect(screen.getByRole('button', { name: /Corrigir login/ })).not.toHaveAttribute('aria-disabled')
  })

  it('busca esconde os cards que não casam e conta quantos aparecem', async () => {
    renderAt('/painel/quadros/board-1')
    await userEvent.type(await screen.findByLabelText('Buscar'), 'login')
    expect(screen.getByText('Corrigir login')).toBeInTheDocument()
    expect(screen.queryByText('Desenhar home')).not.toBeInTheDocument()
    expect(screen.getByText('Mostrando 1 de 3 cards.')).toBeInTheDocument()
  })

  it('"Meus cards" filtra pelos cards da pessoa logada', async () => {
    renderAt('/painel/quadros/board-1', 2, { ...DATA, cardAssignees: { c2: ['user-1'] } })
    await userEvent.click(await screen.findByRole('button', { name: 'Meus cards' }))
    expect(screen.getByText('Desenhar home')).toBeInTheDocument()
    expect(screen.queryByText('Corrigir login')).not.toBeInTheDocument()
  })

  it('renomeia e exclui coluna', async () => {
    const fake = renderAt('/painel/quadros/board-1')
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    await userEvent.click(within(todo).getByRole('button', { name: 'A fazer' }))
    await userEvent.type(within(todo).getByLabelText('Nome da coluna'), '{Control>}a{/Control}Triagem{Enter}')
    expect(await screen.findByRole('region', { name: 'Coluna Triagem' })).toBeInTheDocument()
    expect(fake.boards.calls).toContain('updateColumn:col-1:{"title":"Triagem"}')

    await userEvent.click(screen.getByLabelText('Opções da coluna Concluído'))
    await userEvent.click(
      within(screen.getByRole('region', { name: 'Coluna Concluído' })).getByRole('button', {
        name: 'Excluir coluna',
      }),
    )
    await waitFor(() =>
      expect(screen.queryByRole('region', { name: 'Coluna Concluído' })).not.toBeInTheDocument(),
    )
    expect(fake.boards.calls).toContain('deleteColumn:col-2')
  })

  it('quadro inexistente mostra o erro', async () => {
    renderAt('/painel/quadros/outro')
    expect(await screen.findByText('Quadro não encontrado.')).toBeInTheDocument()
  })
})

describe('painel do card', () => {
  async function openCard(level: 1 | 2 = 2) {
    const fake = renderAt('/painel/quadros/board-1', level)
    await userEvent.click(await screen.findByRole('button', { name: /Corrigir login/ }))
    return { fake, drawer: await screen.findByRole('dialog', { name: 'Card #1' }) }
  }

  it('abre o detalhe, altera a prioridade e fecha com Esc', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.selectOptions(within(drawer).getByLabelText('Prioridade'), 'high')
    await waitFor(() => expect(fake.cards.calls).toContain('updateCard:c1:{"priority":"high"}'))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    expect(
      within(screen.getByRole('region', { name: 'Coluna A fazer' })).getByText('Alta'),
    ).toBeInTheDocument()
  })

  it('mover pela coluna do detalhe usa o plano de movimento', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.selectOptions(within(drawer).getByLabelText('Coluna'), 'col-2')
    await waitFor(() =>
      expect(fake.cards.calls).toContain('updateCard:c1:{"columnId":"col-2","position":2048}'),
    )
  })

  it('mostra o erro do servidor junto do painel', async () => {
    const { fake, drawer } = await openCard()
    fake.cards.fail = true
    await userEvent.selectOptions(within(drawer).getByLabelText('Tipo'), 'bug')
    expect(await within(drawer).findByText('Você não tem permissão para esta ação.')).toBeInTheDocument()
  })

  it('título vazio é recusado com mensagem', async () => {
    const { fake, drawer } = await openCard()
    const title = within(drawer).getByLabelText('Título')
    await userEvent.clear(title)
    await userEvent.tab()
    expect(await within(drawer).findByText('Informe o título do card.')).toBeInTheDocument()
    expect(fake.cards.calls.filter((call) => call.startsWith('updateCard'))).toEqual([])
  })

  it('checklist: adiciona um item e marca como feito', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.type(await within(drawer).findByLabelText('Novo item'), 'Escrever teste{Enter}')
    const item = await within(drawer).findByLabelText('Escrever teste')
    await userEvent.click(item)
    await waitFor(() => expect(fake.cards.calls).toContain('setChecklistItemDone:item-1:true'))
    expect(within(drawer).getByText('1/1')).toBeInTheDocument()
  })

  it('comentários: quem só vê também comenta, mas não edita o card', async () => {
    const { fake, drawer } = await openCard(1)
    expect(within(drawer).getByLabelText('Título')).toBeDisabled()
    expect(within(drawer).queryByRole('button', { name: 'Excluir card' })).not.toBeInTheDocument()
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comentários' }))
    await userEvent.type(await within(drawer).findByLabelText('Novo comentário'), 'Vou olhar hoje')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Comentar' }))
    expect(await within(drawer).findByText('Vou olhar hoje')).toBeInTheDocument()
    expect(fake.cards.calls).toContain('addComment:Vou olhar hoje')
  })

  it('exclui o card depois de confirmar', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.click(within(drawer).getByRole('button', { name: 'Excluir card' }))
    await waitFor(() => expect(screen.queryByText('Corrigir login')).not.toBeInTheDocument())
    expect(fake.cards.calls).toContain('deleteCard:c1')
  })
})
