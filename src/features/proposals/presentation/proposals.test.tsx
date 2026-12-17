// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ProposalPage from './ProposalPage'
import ProposalsPage from './ProposalsPage'
import { ProposalsProvider } from './ProposalsProvider'
import TemplatesPage from './TemplatesPage'
import { clientOption, createFakeProposals, item, proposal, step, template } from '../testing/fakes'
import { AuthProvider, ProtectedRoute } from '@/features/access-control'
import { AiCenterProvider } from '@/features/ai-center'
import { createFakeAiCenter, sampleCenter } from '@/features/ai-center/testing/fakes'
import { TemplateAssistantProvider } from '@/features/template-assistant'
import { createFakeTemplateAssistant } from '@/features/template-assistant/testing/fakes'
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

/** Central de IA com um modelo no uso padrão (a IA atende) ou sem nenhum. */
const aiCenter = (available: boolean) =>
  createFakeAiCenter(
    sampleCenter({
      assignments: available ? [{ purpose: 'padrao', model: { provider: 'openai', modelId: 'gpt-a' } }] : [],
    }),
  ).services

function renderAt(
  path: string,
  level: 1 | 2 = 2,
  proposals = PROPOSALS,
  templates = [template()],
  aiAvailable = true,
) {
  const assistant = createFakeTemplateAssistant()
  const fake = createFakeProposals(proposals, CLIENTS, templates)
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { propostas: level, contratos: 2 })),
  })
  render(
    <AuthProvider services={access.services}>
      <AiCenterProvider services={aiCenter(aiAvailable)}>
        <TemplateAssistantProvider services={assistant.services}>
          <ProposalsProvider services={fake.services}>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route path="/painel/propostas" element={<ProposalsPage />} />
                  <Route path="/painel/propostas/nova" element={<ProposalPage />} />
                  <Route path="/painel/propostas/modelos" element={<TemplatesPage />} />
                  <Route path="/painel/propostas/:id" element={<ProposalPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </ProposalsProvider>
        </TemplateAssistantProvider>
      </AiCenterProvider>
    </AuthProvider>,
  )
  return { ...fake, assistant }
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
    await waitFor(() => expect(fake.proposals.calls).toContain('approve:p2:Aceita por e-mail:-'))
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

const PLANS = proposal({
  id: 'p9',
  number: 9,
  title: 'Manutenção',
  status: 'enviada',
  items: [
    item({
      billing: 'mensal',
      title: 'Plano Essencial',
      unitCents: 60000,
      alternative: true,
      description: 'Indicado para: o básico.\n- Verificações\n- Ajustes',
    }),
    item({ billing: 'mensal', title: 'Plano Completo', unitCents: 120000, alternative: true }),
  ],
})

describe('planos alternativos', () => {
  it('o documento lista os planos sem somá-los, com a descrição formatada', async () => {
    renderAt('/painel/propostas/p9', 2, [PLANS])
    expect(await screen.findByRole('table', { name: 'Resumo dos planos' })).toBeInTheDocument()
    expect(screen.getByText('O cliente escolhe um dos planos abaixo.')).toBeInTheDocument()
    expect(screen.getByText('Indicado para: o básico.')).toBeInTheDocument()
    expect(screen.getByText('Verificações')).toBeInTheDocument()
    expect(screen.queryByText('Plano escolhido')).not.toBeInTheDocument()
    expect(screen.queryByText('Recorrente')).not.toBeInTheDocument()
  })

  it('aprovar exige escolher o plano e grava a escolha', async () => {
    const fake = renderAt('/painel/propostas/p9', 2, [PLANS])
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar aprovação' }))
    expect(await screen.findByText('Escolha qual plano o cliente aprovou.')).toBeInTheDocument()
    expect(fake.proposals.calls.some((c) => c.startsWith('approve'))).toBe(false)

    await userEvent.click(screen.getByRole('radio', { name: /Plano Completo/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Registrar aprovação' }))
    await waitFor(() => expect(fake.proposals.calls).toContain('approve:p9::1'))
  })

  it('proposta aprovada destaca o plano escolhido e soma só ele', async () => {
    renderAt('/painel/propostas/p9', 2, [{ ...PLANS, status: 'aprovada', chosenPosition: 1 }])
    expect(await screen.findByText('Plano escolhido', { selector: 'span' })).toBeInTheDocument()
    expect(screen.getByText('Plano escolhido (Plano Completo)')).toBeInTheDocument()
    expect(screen.getByText(/R\$\s?1\.200,00\/mês/, { selector: 'dd' })).toBeInTheDocument()
  })

  it('no editor, o item pode ser marcado como plano alternativo e some da soma', async () => {
    renderAt('/painel/propostas/p1')
    await screen.findByLabelText('Título')
    expect(screen.getByLabelText('Plano alternativo (item 1)')).not.toBeChecked()
    await userEvent.click(screen.getByLabelText('Plano alternativo (item 1)'))
    expect(screen.getByText(/planos alternativos não entram na soma/i)).toBeInTheDocument()
  })
})

const BIG = proposal({
  id: 'p10',
  number: 10,
  title: 'Plataforma',
  status: 'enviada',
  items: [
    item({
      title: 'Plano Essencial',
      alternative: true,
      steps: [
        step({
          title: 'Levantamento',
          description: 'Entrevistas e requisitos.\n- Fluxos\n- Telas',
          quantity: 20,
        }),
        step({ title: 'Desenvolvimento', quantity: 80 }),
      ],
    }),
    item({
      title: 'Plano Completo',
      alternative: true,
      steps: [
        step({ title: 'Levantamento', quantity: 30 }),
        step({ title: 'Suporte', billing: 'mensal', quantity: 1, unitCents: 200000 }),
      ],
    }),
    item({ title: 'Diagnóstico', unitCents: 100000, steps: [step({ title: 'Entrevistas', quantity: 4 })] }),
  ],
})

describe('etapas dos itens', () => {
  it('o documento mostra as etapas de cada plano, com explicação e valores', async () => {
    renderAt('/painel/propostas/p10', 2, [BIG])
    const essencial = await screen.findByRole('table', { name: 'Etapas de Plano Essencial' })
    expect(within(essencial).getByText('Levantamento')).toBeInTheDocument()
    expect(within(essencial).getByText('Entrevistas e requisitos.')).toBeInTheDocument()
    expect(within(essencial).getByText('Fluxos')).toBeInTheDocument()
    // 20 h × R$ 150 e 80 h × R$ 150
    expect(within(essencial).getByText('R$ 3.000,00')).toBeInTheDocument()
    expect(within(essencial).getByText('R$ 12.000,00')).toBeInTheDocument()
    // resumo dos planos: soma de cada um, com o mensal separado
    const summary = screen.getByRole('table', { name: 'Resumo dos planos' })
    expect(within(summary).getByText('R$ 15.000,00')).toBeInTheDocument()
    expect(within(summary).getByText('R$ 4.500,00 + R$ 2.000,00/mês')).toBeInTheDocument()
  })

  it('item fixo com etapas aparece no investimento e entra na soma', async () => {
    renderAt('/painel/propostas/p10', 2, [BIG])
    await screen.findByRole('table', { name: 'Etapas de Plano Completo' })
    expect(screen.getByText('Diagnóstico')).toBeInTheDocument()
    expect(screen.getByText('Entrevistas')).toBeInTheDocument()
    // 4 h × R$ 150 = R$ 600 (o item mostra a soma das etapas, não o valor antigo dele)
    expect(screen.getAllByText('R$ 600,00').length).toBeGreaterThan(0)
    expect(screen.getByText('Total inicial').nextSibling).toHaveTextContent('R$ 600,00')
  })

  it('a escolha do plano mostra o valor de cada um', async () => {
    renderAt('/painel/propostas/p10', 2, [BIG])
    expect(
      await screen.findByRole('radio', { name: /Plano Completo — R\$ 4\.500,00 \+ R\$ 2\.000,00\/mês/ }),
    ).toBeInTheDocument()
  })

  it('no editor, divide o item em etapas e salva com elas', async () => {
    const fake = renderAt('/painel/propostas/p1')
    await screen.findByLabelText('Título')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar etapa ao item 1' }))
    // com etapas, cobrança e valor do próprio item saem da tela
    expect(screen.queryByLabelText('Valor unitário (item 1)')).not.toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Nome da etapa 1 do item 1'), 'Levantamento')
    await userEvent.clear(screen.getByLabelText('Quantidade da etapa 1 do item 1'))
    await userEvent.type(screen.getByLabelText('Quantidade da etapa 1 do item 1'), '20')
    await userEvent.type(screen.getByLabelText('Valor unitário da etapa 1 do item 1'), '150,00')
    await userEvent.type(
      screen.getByLabelText('Explicação da etapa 1 do item 1 (opcional)'),
      'Entrevistas e requisitos',
    )
    expect(screen.getByText('Soma das etapas:')).toHaveTextContent('R$ 3.000,00')

    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(fake.proposals.saved).toHaveLength(1))
    expect(fake.proposals.saved[0]?.items[0]).toMatchObject({
      quantity: 1,
      unitCents: 0,
      steps: [
        {
          title: 'Levantamento',
          billing: 'hora',
          quantity: 20,
          unitCents: 15000,
          description: 'Entrevistas e requisitos',
        },
      ],
    })
  })

  it('reordena e remove etapas', async () => {
    renderAt('/painel/propostas/p10', 2, [{ ...BIG, status: 'rascunho' }])
    await screen.findByLabelText('Título')
    const first = () => screen.getByLabelText('Nome da etapa 1 do item 1')
    expect(first()).toHaveValue('Levantamento')
    await userEvent.click(screen.getByRole('button', { name: 'Descer etapa 1 do item 1' }))
    expect(first()).toHaveValue('Desenvolvimento')
    await userEvent.click(screen.getByRole('button', { name: 'Remover etapa 1 do item 1' }))
    expect(first()).toHaveValue('Levantamento')
    expect(screen.queryByLabelText('Nome da etapa 2 do item 1')).not.toBeInTheDocument()
  })

  it('duplica um plano com as etapas para criar uma variação', async () => {
    const fake = renderAt('/painel/propostas/p10', 2, [{ ...BIG, status: 'rascunho' }])
    await screen.findByLabelText('Título')
    await userEvent.click(screen.getByRole('button', { name: 'Duplicar item 1' }))
    expect(screen.getByLabelText('Nome do item 2')).toHaveValue('Plano Essencial (cópia)')
    expect(screen.getByLabelText('Nome da etapa 2 do item 2')).toHaveValue('Desenvolvimento')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    await waitFor(() => expect(fake.proposals.saved).toHaveLength(1))
    expect(fake.proposals.saved[0]?.items.map((i) => [i.title, i.steps.length])).toEqual([
      ['Plano Essencial', 2],
      ['Plano Essencial (cópia)', 2],
      ['Plano Completo', 2],
      ['Diagnóstico', 1],
    ])
  })

  it('recolhe um item grande e mostra o resumo dele', async () => {
    renderAt('/painel/propostas/p10', 2, [{ ...BIG, status: 'rascunho' }])
    await screen.findByLabelText('Título')
    await userEvent.click(screen.getByRole('button', { name: 'Recolher item 2' }))
    expect(screen.queryByLabelText('Nome do item 2')).not.toBeInTheDocument()
    expect(screen.getByText('Plano Completo · 2 etapas · plano alternativo')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Expandir item 2' }))
    expect(screen.getByLabelText('Nome do item 2')).toHaveValue('Plano Completo')
  })

  it('aponta a etapa com valor inválido ao salvar', async () => {
    renderAt('/painel/propostas/p1')
    await screen.findByLabelText('Título')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar etapa ao item 1' }))
    await userEvent.type(screen.getByLabelText('Nome da etapa 1 do item 1'), 'Dev')
    await userEvent.type(screen.getByLabelText('Valor unitário da etapa 1 do item 1'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar rascunho' }))
    expect(await screen.findByText(/Etapa 1: valor unitário inválido/)).toBeInTheDocument()
  })
})

describe('texto a partir do modelo', () => {
  it('aplica o modelo com os dados do cliente e preenche o texto', async () => {
    renderAt('/painel/propostas/p1')
    await userEvent.selectOptions(await screen.findByLabelText('Modelo de texto'), 'tpl-1')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar texto do modelo' }))
    expect(await screen.findByText(/Texto gerado do modelo/)).toBeInTheDocument()
    expect(screen.getByLabelText('Texto')).toHaveValue('# Condições\n\nPara Acme Ltda.')
  })

  it('pede os parâmetros que o modelo usa', async () => {
    renderAt('/painel/propostas/p1', 2, PROPOSALS, [
      template({ body: 'Hora extra: {{param_hora_adicional}}', id: 'tpl-2', name: 'Com hora' }),
    ])
    await userEvent.selectOptions(await screen.findByLabelText('Modelo de texto'), 'tpl-2')
    await userEvent.type(screen.getByLabelText('Valor da hora adicional'), '200')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar texto do modelo' }))
    await waitFor(() => expect(screen.getByLabelText('Texto')).toHaveValue('Hora extra: R$ 200,00'))
  })

  it('texto com campo a preencher não deixa enviar', async () => {
    renderAt('/painel/propostas/p1', 2, [
      proposal({ id: 'p1', body: 'Valor: [preencher: Valor da hora adicional]' }),
    ])
    await userEvent.click(await screen.findByRole('button', { name: 'Salvar e enviar' }))
    expect(await screen.findByText(/Ainda há campos para preencher/)).toBeInTheDocument()
  })
})

describe('modelos de proposta', () => {
  it('lista, cria a partir do modelo pronto e valida variável desconhecida', async () => {
    const fake = renderAt('/painel/propostas/modelos')
    expect(await screen.findByText('Serviço recorrente')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Novo modelo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Partir do modelo pronto' }))
    await userEvent.click(screen.getByRole('button', { name: 'Criar modelo' }))
    await waitFor(() =>
      expect(fake.templates.calls).toEqual(['create:Serviço recorrente (manutenção e suporte)']),
    )
  })

  it('recusa variável desconhecida', async () => {
    renderAt('/painel/propostas/modelos')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
    await userEvent.type(screen.getByLabelText('Nome do modelo'), 'Meu modelo')
    await userEvent.type(screen.getByLabelText('Texto do modelo'), 'Olá {{{{cliente_nme}}')
    await userEvent.click(screen.getByRole('button', { name: 'Criar modelo' }))
    expect(await screen.findByText(/Variável desconhecida no texto: \{\{cliente_nme\}\}/)).toBeInTheDocument()
  })

  describe('destaque das marcações', () => {
    async function openNew() {
      const fake = renderAt('/painel/propostas/modelos')
      await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
      return fake
    }

    it('liga e desliga o destaque, e lista as marcações do texto', async () => {
      await openNew()
      const toggle = screen.getByRole('button', { name: 'Destacar marcações' })
      expect(toggle).toBeDisabled()
      await userEvent.click(screen.getByLabelText('Texto do modelo'))
      await userEvent.paste('Para {{cliente_nome}} e {{param_hora_adicional}} [preencher: prazo]')
      await userEvent.click(toggle)

      expect(screen.getByRole('button', { name: 'Ocultar destaques' })).toHaveAttribute(
        'aria-pressed',
        'true',
      )
      const legend = screen.getByRole('region', { name: 'Marcações do texto' })
      expect(within(legend).getByText('3 marcações no texto.')).toBeInTheDocument()
      const marks = Array.from(document.querySelectorAll('.ds-tagarea mark')).map((m) => [
        m.className,
        m.textContent,
      ])
      expect(marks).toEqual([
        ['ds-tag ds-tag--variavel', '{{cliente_nome}}'],
        ['ds-tag ds-tag--parametro', '{{param_hora_adicional}}'],
        ['ds-tag ds-tag--pendente', '[preencher: prazo]'],
      ])

      await userEvent.click(screen.getByRole('button', { name: 'Ocultar destaques' }))
      expect(screen.queryByRole('region', { name: 'Marcações do texto' })).not.toBeInTheDocument()
      expect(document.querySelector('.ds-tagarea')).not.toHaveClass('ds-tagarea--on')
    })

    it('aponta a marcação que não existe', async () => {
      await openNew()
      await userEvent.click(screen.getByLabelText('Texto do modelo'))
      await userEvent.paste('Olá {{cliente_nme}}')
      await userEvent.click(screen.getByRole('button', { name: 'Destacar marcações' }))
      const legend = screen.getByRole('region', { name: 'Marcações do texto' })
      expect(within(legend).getByRole('alert')).toHaveTextContent('{{cliente_nme}}')
      expect(document.querySelector('.ds-tagarea .ds-tag--desconhecida')).toHaveTextContent('{{cliente_nme}}')
    })
  })

  describe('criar a partir de um PDF', () => {
    const pdf = () => new File(['%PDF'], 'contrato-acme.pdf', { type: 'application/pdf' })
    const open = () => screen.findByRole('button', { name: 'Criar a partir de um PDF com IA' })
    const upload = () => userEvent.upload(screen.getByLabelText('Arquivo (PDF ou .txt)'), pdf())

    async function importPdf(aiAvailable = true) {
      const fake = renderAt('/painel/propostas/modelos', 2, undefined, undefined, aiAvailable)
      await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
      return fake
    }

    it('lê o PDF, pede o modelo à IA, mostra a revisão e aplica no editor com o destaque ligado', async () => {
      const fake = await importPdf()
      await userEvent.click(await open())
      await upload()
      expect(
        await screen.findByText('Texto extraído de contrato-acme.pdf. Confira abaixo.'),
      ).toBeInTheDocument()

      await userEvent.click(screen.getByRole('button', { name: 'Criar modelo com IA' }))
      expect(
        await screen.findByRole('heading', { name: 'Modelo sugerido: Prestação de serviços' }),
      ).toBeInTheDocument()
      expect(screen.getByText('Prazo de garantia ficou fixo.')).toBeInTheDocument()
      expect(fake.assistant.gateway.calls[0]).toMatchObject({ kind: 'proposta' })
      expect(fake.assistant.gateway.calls[0]?.text).toContain('Foro de Curitiba')

      await userEvent.click(screen.getByRole('button', { name: 'Usar este modelo no editor' }))
      expect(screen.getByLabelText('Nome do modelo')).toHaveValue('Prestação de serviços')
      expect((screen.getByLabelText('Texto do modelo') as HTMLTextAreaElement).value).toContain(
        '{{cliente_nome}}',
      )
      expect(screen.getByRole('button', { name: 'Ocultar destaques' })).toBeInTheDocument()
      expect(screen.queryByText('Criar o modelo a partir de um PDF')).not.toBeInTheDocument()
    })

    it('não troca o nome que a pessoa já digitou', async () => {
      await importPdf()
      await userEvent.type(screen.getByLabelText('Nome do modelo'), 'Meu nome')
      await userEvent.click(await open())
      await upload()
      await userEvent.click(await screen.findByRole('button', { name: 'Criar modelo com IA' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Usar este modelo no editor' }))
      expect(screen.getByLabelText('Nome do modelo')).toHaveValue('Meu nome')
    })

    it('mostra o erro de leitura e o da IA, e aceita o texto colado', async () => {
      const fake = await importPdf()
      await userEvent.click(await open())
      fake.assistant.reader.fail = true
      await upload()
      expect(await screen.findByText('Não consegui ler este PDF.')).toBeInTheDocument()

      await userEvent.click(screen.getByLabelText('Texto da proposta'))
      await userEvent.paste(
        'Contrato entre Acme Ltda e a Domínia, no valor de R$ 5.000,00, foro de Curitiba.',
      )
      fake.assistant.gateway.result = {
        ok: false,
        error: { code: 'http-422', message: 'A IA não devolveu o modelo completo.' },
      }
      await userEvent.click(screen.getByRole('button', { name: 'Criar modelo com IA' }))
      expect(await screen.findByText('A IA não devolveu o modelo completo.')).toBeInTheDocument()
    })

    it('sem modelo de IA escolhido na Central, explica o que fazer em vez do botão', async () => {
      await importPdf(false)
      expect(await screen.findByText(/peça ao administrador que escolha um modelo de IA/)).toBeInTheDocument()
      expect(
        screen.queryByRole('button', { name: 'Criar a partir de um PDF com IA' }),
      ).not.toBeInTheDocument()
    })
  })
})
