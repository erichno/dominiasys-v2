// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import AllCardsPage from './AllCardsPage'
import BoardPage from './BoardPage'
import { GuestBoardPage, GuestBoardsPage } from './GuestBoardPages'
import BoardsPage from './BoardsPage'
import { BoardsProvider } from './BoardsProvider'
import { board, boardData, card, createFakeBoards, person } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import { AiCenterProvider } from '@/features/ai-center'
import { createFakeAiCenter, sampleCenter } from '@/features/ai-center/testing/fakes'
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

/** Central de IA com um modelo no uso padrão (a IA atende) ou sem nenhum. */
const aiCenter = (available: boolean) =>
  createFakeAiCenter(
    sampleCenter({
      assignments: available ? [{ purpose: 'padrao', model: { provider: 'openai', modelId: 'gpt-a' } }] : [],
    }),
  ).services

function renderAt(path: string, level: 1 | 2 = 2, data = DATA, aiAvailable = true) {
  const fake = createFakeBoards(data, [person('user-1', 'Maria Souza'), person('u2', 'João Lima')])
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { quadros: level })),
  })
  render(
    <AuthProvider services={access.services}>
      <AiCenterProvider services={aiCenter(aiAvailable)}>
        <BoardsProvider services={fake.services}>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route element={<ProtectedRoute />}>
                <Route path="/painel/quadros" element={<BoardsPage />} />
                <Route path="/painel/quadros/todos" element={<AllCardsPage />} />
                <Route path="/painel/quadros/:id" element={<BoardPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </BoardsProvider>
      </AiCenterProvider>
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

  it('anexos: envia vários arquivos, lista com tipo e tamanho e registra no card', async () => {
    const { fake, drawer } = await openCard()
    expect(await within(drawer).findByText('Nenhum anexo.')).toBeInTheDocument()
    const input = within(drawer).getByLabelText('Escolher arquivos para anexar')
    await userEvent.upload(input, [
      new File([new Uint8Array(2048)], 'Orçamento.xlsx', { type: '' }),
      new File(['x'], 'foto.png', { type: 'image/png' }),
    ])
    expect(await within(drawer).findByText('Orçamento.xlsx')).toBeInTheDocument()
    expect(within(drawer).getByText('foto.png')).toBeInTheDocument()
    expect(within(drawer).getByText(/Planilha · 2 KB/)).toBeInTheDocument()
    expect(fake.attachments.calls).toEqual(
      expect.arrayContaining(['upload:c1:Orçamento.xlsx', 'upload:c1:foto.png']),
    )
    expect(within(drawer).getByRole('heading', { name: /Anexos/ })).toHaveTextContent('2')
  })

  it('anexos: arquivo vazio é recusado com mensagem, sem enviar', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.upload(
      await within(drawer).findByLabelText('Escolher arquivos para anexar'),
      new File([], 'vazio.txt', { type: 'text/plain' }),
    )
    expect(await within(drawer).findByText('“vazio.txt” está vazio.')).toBeInTheDocument()
    expect(fake.attachments.calls.filter((call) => call.startsWith('upload'))).toEqual([])
  })

  it('anexos: remove depois de confirmar', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.upload(
      await within(drawer).findByLabelText('Escolher arquivos para anexar'),
      new File(['x'], 'contrato.pdf', { type: 'application/pdf' }),
    )
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Remover contrato.pdf' }))
    await waitFor(() => expect(within(drawer).queryByText('contrato.pdf')).not.toBeInTheDocument())
    expect(fake.attachments.calls).toContain('remove:att-1')
  })

  it('anexos: amplia a imagem e navega entre elas (setas, teclado, volta ao fim) sem fechar o painel', async () => {
    const { drawer } = await openCard()
    await userEvent.upload(await within(drawer).findByLabelText('Escolher arquivos para anexar'), [
      new File(['1'], 'primeira.png', { type: 'image/png' }),
      new File(['x'], 'contrato.pdf', { type: 'application/pdf' }),
      new File(['2'], 'segunda.jpg', { type: 'image/jpeg' }),
    ])
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Ampliar primeira.png' }))
    const viewer = await screen.findByRole('dialog', { name: 'Imagem 1 de 2: primeira.png' })
    expect(within(viewer).getByRole('img', { name: 'primeira.png' })).toHaveAttribute(
      'src',
      expect.stringContaining('primeira.png'),
    )

    await userEvent.click(within(viewer).getByRole('button', { name: 'Próxima imagem' }))
    expect(await screen.findByRole('dialog', { name: 'Imagem 2 de 2: segunda.jpg' })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowRight}')
    expect(await screen.findByRole('dialog', { name: 'Imagem 1 de 2: primeira.png' })).toBeInTheDocument()
    await userEvent.keyboard('{ArrowLeft}')
    expect(await screen.findByRole('dialog', { name: 'Imagem 2 de 2: segunda.jpg' })).toBeInTheDocument()

    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Imagem/ })).not.toBeInTheDocument())
    expect(screen.getByRole('dialog', { name: 'Card #1' })).toBeInTheDocument()
  })

  it('anexos: com uma só imagem não há setas, e o botão fecha', async () => {
    const { drawer } = await openCard()
    await userEvent.upload(
      await within(drawer).findByLabelText('Escolher arquivos para anexar'),
      new File(['1'], 'unica.png', { type: 'image/png' }),
    )
    await userEvent.click(await within(drawer).findByRole('button', { name: 'Ampliar unica.png' }))
    const viewer = await screen.findByRole('dialog', { name: 'Imagem 1 de 1: unica.png' })
    expect(within(viewer).queryByRole('button', { name: 'Próxima imagem' })).not.toBeInTheDocument()
    await userEvent.click(within(viewer).getByRole('button', { name: 'Fechar imagem' }))
    await waitFor(() => expect(screen.queryByRole('dialog', { name: /^Imagem/ })).not.toBeInTheDocument())
  })

  it('anexos: o card do quadro mostra o grampo com a quantidade e some ao remover todos', async () => {
    const { drawer } = await openCard()
    const tile = () => screen.getByRole('button', { name: /Corrigir login/ })
    expect(within(tile()).queryByText(/anexo/)).not.toBeInTheDocument()
    await userEvent.upload(await within(drawer).findByLabelText('Escolher arquivos para anexar'), [
      new File(['1'], 'a.png', { type: 'image/png' }),
      new File(['2'], 'b.pdf', { type: 'application/pdf' }),
    ])
    await waitFor(() => expect(within(tile()).getByTitle('2 anexos')).toBeInTheDocument())
    await userEvent.click(within(drawer).getByRole('button', { name: 'Remover a.png' }))
    await waitFor(() => expect(within(tile()).getByTitle('1 anexo')).toBeInTheDocument())
    await userEvent.click(within(drawer).getByRole('button', { name: 'Remover b.pdf' }))
    await waitFor(() => expect(within(tile()).queryByTitle(/anexo/)).not.toBeInTheDocument())
  })

  it('anexos: quem só vê abre e baixa, mas não envia nem remove', async () => {
    const fake = createFakeBoards(DATA, [person('user-1', 'Maria Souza')])
    await fake.services.attachments.add('c1', new File(['x'], 'ata.docx'), [])
    const access = fakeServices({
      auth: new FakeAuthGateway(session()),
      access: new FakeAccessRepository(accessContext('staff', { quadros: 1 })),
    })
    render(
      <AuthProvider services={access.services}>
        <AiCenterProvider services={aiCenter(false)}>
          <BoardsProvider services={fake.services}>
            <MemoryRouter initialEntries={['/painel/quadros/board-1']}>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route path="/painel/quadros/:id" element={<BoardPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </BoardsProvider>
        </AiCenterProvider>
      </AuthProvider>,
    )
    await userEvent.click(await screen.findByRole('button', { name: /Corrigir login/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Card #1' })
    expect(await within(drawer).findByText('ata.docx')).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: 'Abrir ata.docx' })).toBeInTheDocument()
    expect(within(drawer).getByRole('button', { name: 'Baixar ata.docx' })).toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: 'Anexar arquivos' })).not.toBeInTheDocument()
    expect(within(drawer).queryByRole('button', { name: 'Remover ata.docx' })).not.toBeInTheDocument()
  })

  it('exclui o card depois de confirmar', async () => {
    const { fake, drawer } = await openCard()
    await userEvent.click(within(drawer).getByRole('button', { name: 'Excluir card' }))
    await waitFor(() => expect(screen.queryByText('Corrigir login')).not.toBeInTheDocument())
    expect(fake.cards.calls).toContain('deleteCard:c1')
  })
})

describe('importar lista', () => {
  async function openImport(level: 1 | 2 = 2, aiAvailable = true) {
    const fake = renderAt('/painel/quadros/board-1', level, DATA, aiAvailable)
    await screen.findByRole('region', { name: 'Coluna A fazer' })
    if (level === 2) await userEvent.click(screen.getByRole('button', { name: 'Importar lista' }))
    return fake
  }

  it('quem só vê não tem o botão', async () => {
    await openImport(1)
    expect(screen.queryByRole('button', { name: 'Importar lista' })).not.toBeInTheDocument()
  })

  it('separa sem IA, deixa revisar e cria só o que ficou marcado', async () => {
    const fake = await openImport()
    const panel = screen.getByRole('region', { name: 'Importar lista' })
    await userEvent.type(
      within(panel).getByLabelText('Lista de pendências'),
      'Maria Souza: revisar contrato\nEnviar proposta urgente\nLigar para o cliente',
    )
    await userEvent.click(within(panel).getByRole('button', { name: 'Separar sem IA' }))
    expect(await within(panel).findByDisplayValue('Revisar contrato')).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Criar 3 cards' })).toBeInTheDocument()

    await userEvent.click(within(panel).getByLabelText('Criar o card 3'))
    await userEvent.click(within(panel).getByRole('button', { name: 'Criar 2 cards' }))

    await waitFor(() => expect(fake.cards.imported).toHaveLength(1))
    const { boardId, cards } = fake.cards.imported[0]!
    expect(boardId).toBe('board-1')
    expect(cards.map((c) => c.title)).toEqual(['Revisar contrato', 'Enviar proposta urgente'])
    expect(cards[0]!.assigneeIds).toEqual(['user-1']) // "Maria Souza:" reconhecida
    expect(cards[1]!.priority).toBe('urgent')
    expect(await screen.findByText('2 cards criados.')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Importar lista' })).not.toBeInTheDocument()
  })

  it('com IA: mostra o que ela separou, sem criar nada até confirmar', async () => {
    const fake = await openImport()
    fake.importer.items = [
      {
        title: 'Revisar contrato',
        description: 'Conferir as cláusulas.',
        assignees: ['u2'],
        priority: 'high',
      },
      { title: 'Corrigir login', duplicateOf: 1 },
    ]
    const panel = screen.getByRole('region', { name: 'Importar lista' })
    await userEvent.type(within(panel).getByLabelText('Lista de pendências'), 'qualquer coisa colada aqui')
    await userEvent.click(within(panel).getByRole('button', { name: 'Separar com IA' }))

    expect(await within(panel).findByDisplayValue('Revisar contrato')).toBeInTheDocument()
    expect(fake.importer.calls).toHaveLength(1)
    expect(fake.cards.imported).toEqual([])
    // A repetida de um card que já existe vem desmarcada e avisa.
    expect(within(panel).getByLabelText('Criar o card 2')).not.toBeChecked()
    expect(within(panel).getByText(/mesma pendência do card #1/)).toBeInTheDocument()
    expect(within(panel).getByRole('button', { name: 'Criar 1 card' })).toBeInTheDocument()
  })

  it('falha da IA mantém o texto e oferece separar sem IA', async () => {
    const fake = await openImport()
    fake.importer.fail = true
    const panel = screen.getByRole('region', { name: 'Importar lista' })
    await userEvent.type(within(panel).getByLabelText('Lista de pendências'), 'Ligar para o cliente')
    await userEvent.click(within(panel).getByRole('button', { name: 'Separar com IA' }))
    expect(await within(panel).findByText(/Seu texto continua aqui/)).toBeInTheDocument()
    expect(within(panel).getByLabelText('Lista de pendências')).toHaveValue('Ligar para o cliente')
    expect(within(panel).getByRole('button', { name: 'Separar sem IA' })).toBeEnabled()
  })

  it('sem modelo de IA configurado, só a separação simples está disponível', async () => {
    await openImport(2, false)
    const panel = screen.getByRole('region', { name: 'Importar lista' })
    await userEvent.type(within(panel).getByLabelText('Lista de pendências'), 'Ligar para o cliente')
    expect(within(panel).getByRole('button', { name: 'Separar com IA' })).toBeDisabled()
    expect(within(panel).getByRole('button', { name: 'Separar sem IA' })).toBeEnabled()
  })

  it('exige título nos itens incluídos e permite adicionar um item', async () => {
    const fake = await openImport()
    const panel = screen.getByRole('region', { name: 'Importar lista' })
    await userEvent.type(within(panel).getByLabelText('Lista de pendências'), 'Ligar para o cliente')
    await userEvent.click(within(panel).getByRole('button', { name: 'Separar sem IA' }))
    await userEvent.click(await within(panel).findByRole('button', { name: '+ Adicionar um item' }))
    await userEvent.click(within(panel).getByRole('button', { name: 'Criar 2 cards' }))
    expect(await within(panel).findByText('Dê um título a este card.')).toBeInTheDocument()
    expect(fake.cards.imported).toEqual([])
  })
})

describe('todos os cards', () => {
  const OTHER = boardData({
    board: board({ id: 'board-2', title: 'Marketing', color: '#f59e0b' }),
    columns: [
      { id: 'm-1', boardId: 'board-2', title: 'a fazer', color: '#9ca3af', position: 1024, isDone: false },
      { id: 'm-2', boardId: 'board-2', title: 'Concluído', color: '#10b981', position: 2048, isDone: true },
    ],
    cards: [
      card({
        id: 'm-c1',
        boardId: 'board-2',
        columnId: 'm-1',
        number: 1,
        title: 'Post de lançamento',
        dueDate: '2020-01-01',
      }),
    ],
  })

  async function openAll(level: 1 | 2 = 2) {
    const fake = renderAt('/painel/quadros/todos', level)
    fake.boards.others = [OTHER]
    return fake
  }

  it('junta os cards de todos os quadros nas colunas de mesmo nome', async () => {
    await openAll()
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    expect(within(todo).getByText('Corrigir login')).toBeInTheDocument()
    expect(within(todo).getByText('Post de lançamento')).toBeInTheDocument()
    expect(within(todo).getByText('Marketing')).toBeInTheDocument() // de qual quadro é
    expect(screen.getByRole('status')).toHaveTextContent('4 cards em 2 quadros')
    expect(screen.getByRole('status')).toHaveTextContent('1 atrasado')
  })

  it('filtra por quadro', async () => {
    await openAll()
    await screen.findByRole('region', { name: 'Coluna A fazer' })
    const chips = screen.getByRole('group', { name: 'Filtrar por quadro' })
    await userEvent.click(within(chips).getByRole('button', { name: /Marketing/ }))
    const todo = screen.getByRole('region', { name: 'Coluna A fazer' })
    expect(within(todo).queryByText('Corrigir login')).not.toBeInTheDocument()
    expect(within(todo).getByText('Post de lançamento')).toBeInTheDocument()
  })

  it('abrir um card leva ao quadro dele com o card aberto', async () => {
    renderAt('/painel/quadros/board-1?card=c1')
    expect(await screen.findByRole('dialog', { name: 'Card #1' })).toBeInTheDocument()
  })

  it('a lista de quadros tem o atalho para a visão geral', async () => {
    renderAt('/painel/quadros')
    expect(await screen.findByRole('link', { name: 'Todos os cards' })).toHaveAttribute(
      'href',
      '/painel/quadros/todos',
    )
  })
})

describe('compartilhar quadro', () => {
  const entered = {
    userId: 'g1',
    name: 'Ana Souza',
    email: 'ana@cliente.com',
    active: true,
    invitePending: false,
    addedAt: '2026-12-01T10:00:00Z',
    firstSeenAt: '2026-12-03T15:00:00Z',
    lastSeenAt: '2026-12-04T15:00:00Z',
    visits: 3,
  }

  async function openShare(level: 1 | 2 = 2) {
    const fake = renderAt('/painel/quadros/board-1', level)
    await screen.findByRole('region', { name: 'Coluna A fazer' })
    if (level === 2) {
      fake.sharing.members = [entered]
      await userEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    }
    return {
      fake,
      panel: level === 2 ? await screen.findByRole('region', { name: 'Compartilhar quadro' }) : null,
    }
  }

  it('quem só vê não compartilha', async () => {
    await openShare(1)
    expect(screen.queryByRole('button', { name: 'Compartilhar' })).not.toBeInTheDocument()
  })

  it('mostra quem tem acesso, se já entrou, quando e quantas vezes', async () => {
    const { panel } = await openShare()
    const list = within(panel!).getByRole('region', { name: 'Quem tem acesso' })
    expect(await within(list).findByText('Ana Souza')).toBeInTheDocument()
    expect(within(list).getByText('Já entrou')).toBeInTheDocument()
    expect(within(list).getByText(/Entrou pela primeira vez em/)).toBeInTheDocument()
    expect(within(list).getByText(/3 acessos/)).toBeInTheDocument()
  })

  it('avisa quando a pessoa ainda não entrou ou não aceitou o convite', async () => {
    const { fake, panel } = await openShare()
    fake.sharing.members = [
      { ...entered, userId: 'g2', name: 'Beto', firstSeenAt: null, lastSeenAt: null, visits: 0 },
      {
        ...entered,
        userId: 'g3',
        name: 'Caio',
        firstSeenAt: null,
        lastSeenAt: null,
        visits: 0,
        invitePending: true,
      },
    ]
    await userEvent.click(within(panel!).getByRole('button', { name: 'Fechar' }))
    await userEvent.click(screen.getByRole('button', { name: 'Compartilhar' }))
    const list = await screen.findByRole('region', { name: 'Quem tem acesso' })
    expect(await within(list).findByText('Ainda não entrou')).toBeInTheDocument()
    expect(within(list).getByText('Convite pendente')).toBeInTheDocument()
  })

  it('convida por e-mail e atualiza a lista', async () => {
    const { fake, panel } = await openShare()
    await userEvent.type(within(panel!).getByLabelText('E-mail da pessoa'), ' Dani@Cliente.com ')
    await userEvent.type(within(panel!).getByLabelText('Nome'), 'Dani Lima')
    await userEvent.click(within(panel!).getByRole('button', { name: 'Convidar por e-mail' }))
    await waitFor(() =>
      expect(fake.sharing.calls).toContain('add:board-1:dani@cliente.com:Dani Lima:convite'),
    )
    expect(await within(panel!).findByText(/Convite enviado para dani@cliente.com/)).toBeInTheDocument()
    expect(await within(panel!).findByText('Dani Lima')).toBeInTheDocument()
  })

  it('com senha, o botão muda e a senha é enviada', async () => {
    const { fake, panel } = await openShare()
    await userEvent.type(within(panel!).getByLabelText('E-mail da pessoa'), 'dani@cliente.com')
    await userEvent.type(within(panel!).getByLabelText('Nome'), 'Dani')
    await userEvent.click(within(panel!).getAllByRole('button', { name: 'Gerar senha' })[0]!)
    await userEvent.click(within(panel!).getByRole('button', { name: 'Compartilhar com esta senha' }))
    await waitFor(() => expect(fake.sharing.calls.some((call) => call.endsWith(':senha'))).toBe(true))
    expect(await within(panel!).findByText(/já pode entrar com a senha/)).toBeInTheDocument()
  })

  it('mostra a recusa do servidor (ex.: e-mail de quem é da equipe)', async () => {
    const { fake, panel } = await openShare()
    fake.sharing.failWith = 'Este e-mail é de Beto, da equipe.'
    await userEvent.type(within(panel!).getByLabelText('E-mail da pessoa'), 'beto@dominia.com')
    await userEvent.click(within(panel!).getByRole('button', { name: 'Convidar por e-mail' }))
    expect(await within(panel!).findByText('Este e-mail é de Beto, da equipe.')).toBeInTheDocument()
  })

  it('valida antes de enviar', async () => {
    const { fake, panel } = await openShare()
    await userEvent.type(within(panel!).getByLabelText('E-mail da pessoa'), 'nao-e-email')
    await userEvent.click(within(panel!).getByRole('button', { name: 'Convidar por e-mail' }))
    expect(await within(panel!).findByText('E-mail inválido.')).toBeInTheDocument()
    expect(fake.sharing.calls.filter((call) => call.startsWith('add'))).toEqual([])
  })

  it('remove o acesso depois de confirmar', async () => {
    const { fake, panel } = await openShare()
    await userEvent.click(await within(panel!).findByRole('button', { name: 'Remover' }))
    await waitFor(() => expect(fake.sharing.calls).toContain('remove:board-1:g1'))
    await waitFor(() => expect(within(panel!).queryByText('Ana Souza')).not.toBeInTheDocument())
  })
})

describe('quadro visto por um convidado', () => {
  function renderGuest(path: string, data = DATA) {
    const fake = createFakeBoards(data, [person('user-1', 'Maria Souza')])
    const access = fakeServices({
      auth: new FakeAuthGateway(session()),
      access: new FakeAccessRepository(accessContext('collaborator')),
    })
    render(
      <AuthProvider services={access.services}>
        <AiCenterProvider services={aiCenter(false)}>
          <BoardsProvider services={fake.services}>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route path="/quadros" element={<GuestBoardsPage />} />
                  <Route path="/quadros/:id" element={<GuestBoardPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </BoardsProvider>
        </AiCenterProvider>
      </AuthProvider>,
    )
    return fake
  }

  it('com um só quadro compartilhado, abre direto nele', async () => {
    renderGuest('/quadros')
    expect(await screen.findByRole('heading', { name: 'Produto' })).toBeInTheDocument()
  })

  it('só acompanha: sem criar, importar, compartilhar ou configurar', async () => {
    renderGuest('/quadros/board-1')
    const todo = await screen.findByRole('region', { name: 'Coluna A fazer' })
    expect(within(todo).getByText('Corrigir login')).toBeInTheDocument()
    for (const name of [
      'Compartilhar',
      'Importar lista',
      'Configurações',
      '+ Adicionar card',
      '+ Nova coluna',
    ]) {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument()
    }
    expect(screen.queryByRole('link', { name: /Quadros/ })).not.toBeInTheDocument() // sem "← Quadros": um quadro só
  })

  it('registra a entrada no quadro ao abrir', async () => {
    const fake = renderGuest('/quadros/board-1')
    await screen.findByRole('region', { name: 'Coluna A fazer' })
    await waitFor(() => expect(fake.boards.calls).toContain('recordVisit:board-1'))
    expect(fake.boards.calls).toContain('listPeople:board-1')
  })

  it('comenta num card, sem poder editá-lo', async () => {
    const fake = renderGuest('/quadros/board-1')
    await userEvent.click(await screen.findByRole('button', { name: /Corrigir login/ }))
    const drawer = await screen.findByRole('dialog', { name: 'Card #1' })
    expect(within(drawer).getByLabelText('Título')).toBeDisabled()
    await userEvent.click(within(drawer).getByRole('tab', { name: 'Comentários' }))
    await userEvent.type(await within(drawer).findByLabelText('Novo comentário'), 'Posso ajudar com isto')
    await userEvent.click(within(drawer).getByRole('button', { name: 'Comentar' }))
    expect(await within(drawer).findByText('Posso ajudar com isto')).toBeInTheDocument()
    expect(fake.cards.calls).toContain('addComment:Posso ajudar com isto')
  })

  it('quadro que não é dele mostra a mensagem, sem vazar nada', async () => {
    renderGuest('/quadros/outro-quadro')
    expect(await screen.findByText(/não existe ou não foi compartilhado com você/)).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: /Coluna/ })).not.toBeInTheDocument()
  })
})
