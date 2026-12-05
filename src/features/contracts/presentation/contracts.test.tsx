// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ContractPage from './ContractPage'
import { ContractsProvider } from './ContractsProvider'
import ContractsPage from './ContractsPage'
import NewContractPage from './NewContractPage'
import TemplatesPage from './TemplatesPage'
import { companySnapshot, contract, createFakeContracts, template } from '../testing/fakes'
import { DEVELOPMENT_CONTRACT } from '../domain/starter-template'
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

const CONTRACTS = [
  contract({ id: 'k1', number: 1, title: 'Contrato Acme', status: 'rascunho' }),
  contract({ id: 'k2', number: 2, title: 'Contrato Beta', clientId: 'client-2', status: 'enviado' }),
  contract({
    id: 'k3',
    number: 3,
    title: 'Contrato Gama',
    status: 'assinado',
    signedBy: 'Ana Souza',
    signedOn: '2026-12-10',
  }),
  contract({
    id: 'k4',
    number: 4,
    title: 'Contrato Pendente',
    body: 'CNPJ [preencher: CNPJ/CPF do cliente]',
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
  options: Parameters<typeof createFakeContracts>[0] = {},
  aiAvailable = true,
) {
  const assistant = createFakeTemplateAssistant()
  const fake = createFakeContracts({
    contracts: CONTRACTS,
    clients: [
      { id: 'client-1', name: 'Acme Ltda', archived: false },
      { id: 'client-2', name: 'Beta Tech', archived: false },
    ],
    ...options,
  })
  const access = fakeServices({
    auth: new FakeAuthGateway(session()),
    access: new FakeAccessRepository(accessContext('staff', { contratos: level })),
  })
  render(
    <AuthProvider services={access.services}>
      <AiCenterProvider services={aiCenter(aiAvailable)}>
        <TemplateAssistantProvider services={assistant.services}>
          <ContractsProvider services={fake.services}>
            <MemoryRouter initialEntries={[path]}>
              <Routes>
                <Route element={<ProtectedRoute />}>
                  <Route path="/painel/contratos" element={<ContractsPage />} />
                  <Route path="/painel/contratos/novo" element={<NewContractPage />} />
                  <Route path="/painel/contratos/modelos" element={<TemplatesPage />} />
                  <Route path="/painel/contratos/:id" element={<ContractPage />} />
                </Route>
              </Routes>
            </MemoryRouter>
          </ContractsProvider>
        </TemplateAssistantProvider>
      </AiCenterProvider>
    </AuthProvider>,
  )
  return { ...fake, assistant }
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
  vi.spyOn(window, 'print').mockImplementation(() => undefined)
})
afterEach(() => vi.restoreAllMocks())

describe('lista de contratos', () => {
  it('mostra número, cliente, valores, vigência e situação', async () => {
    renderAt('/painel/contratos')
    expect(await screen.findByRole('link', { name: 'Contrato Acme' })).toBeInTheDocument()
    expect(screen.getByText('CONT-0001')).toBeInTheDocument()
    expect(screen.getAllByText('R$ 4.500,00').length).toBeGreaterThan(0)
    expect(screen.getAllByText('10/01/2027 a 31/12/2027').length).toBeGreaterThan(0)
    expect(screen.getByText('Assinado', { selector: '.ds-badge' })).toBeInTheDocument()
  })

  it('filtra por situação e por cliente', async () => {
    renderAt('/painel/contratos')
    await screen.findByRole('link', { name: 'Contrato Acme' })
    await userEvent.selectOptions(screen.getByLabelText('Situação'), 'enviado')
    expect(screen.getByRole('link', { name: 'Contrato Beta' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Contrato Acme' })).not.toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Situação'), '')
    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'client-2')
    expect(screen.getAllByRole('link', { name: /Contrato/ })).toHaveLength(1)
  })

  it('quem só vê não cria contrato', async () => {
    renderAt('/painel/contratos', 1)
    await screen.findByRole('link', { name: 'Contrato Acme' })
    expect(screen.queryByRole('button', { name: 'Novo contrato' })).not.toBeInTheDocument()
  })
})

describe('novo contrato', () => {
  it('gera a partir da proposta aprovada (vinda da URL) e abre o contrato', async () => {
    const fake = renderAt('/painel/contratos/novo?proposta=prop-1')
    expect(await screen.findByLabelText('Proposta aprovada')).toHaveValue('prop-1')
    await userEvent.type(screen.getByLabelText('Início da vigência'), '2027-01-10')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    await waitFor(() => expect(fake.contracts.calls).toContain('create:Contrato — Acme Ltda'))
    expect(fake.contracts.created[0]).toMatchObject({ proposalId: 'prop-1', startsOn: '2027-01-10' })
  })

  it('pede a proposta antes de gerar', async () => {
    const fake = renderAt('/painel/contratos/novo')
    await userEvent.click(await screen.findByRole('button', { name: 'Gerar contrato' }))
    expect(await screen.findByText('Escolha a proposta aprovada.')).toBeInTheDocument()
    expect(fake.contracts.created).toEqual([])
  })

  it('contrato avulso pede o cliente', async () => {
    const fake = renderAt('/painel/contratos/novo')
    await userEvent.click(await screen.findByLabelText('Contrato avulso (só o cliente)'))
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    expect(await screen.findByText('Escolha o cliente.')).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'client-1')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    await waitFor(() =>
      expect(fake.contracts.created[0]).toMatchObject({ proposalId: null, clientId: 'client-1' }),
    )
  })

  it('pede os dados do modelo: parâmetros com padrão, marcos e parcelas', async () => {
    const fake = renderAt('/painel/contratos/novo?proposta=prop-1', 2, {
      company: companySnapshot({ city: 'Campinas' }),
      templates: [template({ body: DEVELOPMENT_CONTRACT.body })],
    })
    expect(await screen.findByLabelText('Dias de garantia corretiva')).toHaveValue('60')
    expect(screen.getByLabelText('Cidade do foro')).toHaveValue('Campinas')
    await userEvent.type(screen.getByLabelText('Horas estimadas'), '120')
    await userEvent.type(screen.getByLabelText('Marco 1 — nome'), 'Fundação')
    await userEvent.click(screen.getByRole('button', { name: 'Adicionar marco' }))
    expect(screen.getByLabelText('Marco 2 — nome')).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Quantidade de parcelas'))
    await userEvent.type(screen.getByLabelText('Quantidade de parcelas'), '3')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    expect(await screen.findByText('Informe o primeiro vencimento das parcelas.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Primeiro vencimento'), '2027-02-10')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    await waitFor(() => expect(fake.contracts.created).toHaveLength(1))
    const body = fake.contracts.created[0]?.body ?? ''
    expect(body).toContain('Fundação')
    expect(body).toContain('120 (cento e vinte)')
    expect(body).toContain('Campinas')
    expect(body).toContain('10/02/2027')
  })

  it('contrato avulso aceita o valor total; valor inválido é recusado', async () => {
    const fake = renderAt('/painel/contratos/novo', 2, {
      templates: [template({ body: 'Total {{proposta_valor_total}}' })],
    })
    await userEvent.click(await screen.findByLabelText('Contrato avulso (só o cliente)'))
    await userEvent.selectOptions(screen.getByLabelText('Cliente'), 'client-1')
    await userEvent.type(screen.getByLabelText('Valor total (R$)'), 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    expect(await screen.findByText(/Valor total inválido/)).toBeInTheDocument()
    await userEvent.clear(screen.getByLabelText('Valor total (R$)'))
    await userEvent.type(screen.getByLabelText('Valor total (R$)'), '1.500,00')
    await userEvent.click(screen.getByRole('button', { name: 'Gerar contrato' }))
    await waitFor(() => expect(fake.contracts.created[0]?.body).toBe('Total R$ 1.500,00'))
  })

  it('avisa quando faltam dados da Domínia e leva ao perfil da empresa', async () => {
    renderAt('/painel/contratos/novo?proposta=prop-1', 2, {
      company: companySnapshot({ legalName: '', document: '' }),
    })
    expect(await screen.findByText(/Faltam dados da Domínia/)).toHaveTextContent('razão social, CNPJ')
    expect(screen.getByRole('link', { name: 'Completar o perfil' })).toHaveAttribute(
      'href',
      '/painel/empresa',
    )
  })

  it('sem modelo ativo, orienta a criar um', async () => {
    renderAt('/painel/contratos/novo', 2, { templates: [template({ active: false })] })
    expect(await screen.findByText(/Nenhum modelo de contrato ativo/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Crie um modelo' })).toHaveAttribute(
      'href',
      '/painel/contratos/modelos',
    )
  })
})

describe('contrato', () => {
  it('rascunho abre no editor e salva', async () => {
    const fake = renderAt('/painel/contratos/k1')
    expect(await screen.findByLabelText('Texto do contrato')).toHaveValue(
      '# Objeto\n\nPrestação de serviços.',
    )
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contrato' }))
    expect(await screen.findByText('Contrato salvo.')).toBeInTheDocument()
    expect(fake.contracts.calls).toContain('update:k1:Contrato Acme')
  })

  it('valor digitado errado é recusado na tela', async () => {
    const fake = renderAt('/painel/contratos/k1')
    const field = await screen.findByLabelText('Valor inicial')
    await userEvent.clear(field)
    await userEvent.type(field, 'abc')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar contrato' }))
    expect(await screen.findByText('Valor inválido. Use o formato 1.500,00.')).toBeInTheDocument()
    expect(fake.contracts.calls).not.toContain('update:k1:Contrato Acme')
  })

  it('campo pendente avisa e impede o envio', async () => {
    const fake = renderAt('/painel/contratos/k4')
    expect(await screen.findByText(/Há 1 campo\(s\) para preencher/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar para assinatura' }))
    expect(await screen.findByText(/Ainda há campos para preencher no texto/)).toBeInTheDocument()
    expect(fake.contracts.calls).not.toContain('setStatus:k4:enviado')
  })

  it('envia o rascunho pronto', async () => {
    const fake = renderAt('/painel/contratos/k1')
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar para assinatura' }))
    await waitFor(() => expect(fake.contracts.calls).toContain('setStatus:k1:enviado'))
  })

  it('enviado vira documento: registra a assinatura exigindo o nome', async () => {
    const fake = renderAt('/painel/contratos/k2')
    expect(await screen.findByRole('article', { name: 'Contrato CONT-0002' })).toBeInTheDocument()
    expect(screen.queryByLabelText('Texto do contrato')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Registrar assinatura' }))
    expect(await screen.findByText('Informe quem assinou.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Quem assinou'), 'Ana Souza')
    await userEvent.click(screen.getByRole('button', { name: 'Registrar assinatura' }))
    await waitFor(() =>
      expect(fake.contracts.calls.some((call) => call.startsWith('setStatus:k2:assinado:Ana Souza:'))).toBe(
        true,
      ),
    )
  })

  it('enviado pode ser reaberto e cancelado com motivo', async () => {
    const fake = renderAt('/painel/contratos/k2')
    await userEvent.click(await screen.findByRole('button', { name: 'Reabrir para editar' }))
    await waitFor(() => expect(fake.contracts.calls).toContain('setStatus:k2:rascunho'))
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar contrato…' }))
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }))
    expect(await screen.findByText('Informe o motivo do cancelamento.')).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Motivo do cancelamento'), 'Cliente desistiu')
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar cancelamento' }))
    await waitFor(() => expect(fake.contracts.calls).toContain('setStatus:k2:cancelado:Cliente desistiu'))
  })

  it('assinado é definitivo: só documento, sem ações de edição', async () => {
    renderAt('/painel/contratos/k3')
    expect(await screen.findByText(/Assinado por/)).toHaveTextContent(
      'Assinado por Ana Souza (Acme Ltda) em 10/12/2026.',
    )
    expect(screen.queryByRole('button', { name: 'Reabrir para editar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar contrato…' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Imprimir / PDF' }))
    expect(window.print).toHaveBeenCalled()
  })

  it('quem só vê enxerga o documento, sem edição', async () => {
    renderAt('/painel/contratos/k1', 1)
    expect(await screen.findByRole('article', { name: 'Contrato CONT-0001' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Salvar contrato' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Enviar para assinatura' })).not.toBeInTheDocument()
  })

  it('campos pendentes aparecem destacados no documento', async () => {
    renderAt('/painel/contratos/k4', 1)
    const mark = await screen.findByText('[preencher: CNPJ/CPF do cliente]')
    expect(mark.tagName).toBe('MARK')
  })

  it('contrato inexistente mostra o erro e o caminho de volta', async () => {
    renderAt('/painel/contratos/nada')
    expect(await screen.findByText('Contrato não encontrado.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Voltar para contratos/ })).toBeInTheDocument()
  })
})

describe('modelos', () => {
  it('lista, edita e exclui', async () => {
    const fake = renderAt('/painel/contratos/modelos')
    expect(await screen.findByText('Prestação de serviços')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Editar Prestação de serviços' }))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar modelo' }))
    await waitFor(() =>
      expect(fake.templates.calls).toContain('templates.update:tpl-1:Prestação de serviços'),
    )
    await userEvent.click(await screen.findByRole('button', { name: 'Excluir Prestação de serviços' }))
    await waitFor(() => expect(fake.templates.calls).toContain('templates.remove:tpl-1'))
  })

  it('novo modelo: parte do texto pronto, insere variável e recusa variável desconhecida', async () => {
    const fake = renderAt('/painel/contratos/modelos')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
    await userEvent.click(screen.getByRole('button', { name: DEVELOPMENT_CONTRACT.name }))
    expect(screen.getByLabelText('Nome do modelo')).toHaveValue(DEVELOPMENT_CONTRACT.name)
    expect((screen.getByLabelText('Texto do modelo') as HTMLTextAreaElement).value).toContain(
      '{{cliente_nome}}',
    )

    await userEvent.click(screen.getByRole('button', { name: 'Criar modelo' }))
    await waitFor(() =>
      expect(fake.templates.calls).toContain(`templates.create:${DEVELOPMENT_CONTRACT.name}`),
    )
  })

  it('variável digitada errada é apontada', async () => {
    const fake = renderAt('/painel/contratos/modelos')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
    await userEvent.type(screen.getByLabelText('Nome do modelo'), 'Teste')
    await userEvent.click(screen.getByLabelText('Texto do modelo'))
    await userEvent.paste('Olá {{cliente_nme}}')
    await userEvent.click(screen.getByRole('button', { name: 'Criar modelo' }))
    expect(await screen.findByText('Variável desconhecida no texto: {{cliente_nme}}.')).toBeInTheDocument()
    expect(fake.templates.calls).not.toContain('templates.create:Teste')
  })

  it('clicar numa variável insere no texto', async () => {
    renderAt('/painel/contratos/modelos')
    await userEvent.click(await screen.findByRole('button', { name: 'Novo modelo' }))
    await userEvent.click(screen.getByRole('button', { name: 'Nome ou razão social do cliente' }))
    expect(screen.getByLabelText('Texto do modelo')).toHaveValue('{{cliente_nome}}')
  })

  describe('destaque das marcações', () => {
    async function openNew() {
      const fake = renderAt('/painel/contratos/modelos')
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
      const fake = renderAt('/painel/contratos/modelos', 2, {}, aiAvailable)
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
      expect(fake.assistant.gateway.calls[0]).toMatchObject({ kind: 'contrato' })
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

      await userEvent.click(screen.getByLabelText('Texto do contrato'))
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
