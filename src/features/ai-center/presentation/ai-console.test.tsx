// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiCenterProvider } from './AiCenterProvider'
import ConsumptionPage from './ConsumptionPage'
import { DictationButton } from './DictationButton'
import ModelsPage from './ModelsPage'
import PricesPage from './PricesPage'
import PromptsPage from './PromptsPage'
import ProvidersPage from './ProvidersPage'
import type { AiCenter } from '../domain/ai-center'
import { createFakeAiCenter, sampleCenter, sampleReport } from '../testing/fakes'

function renderAt(
  path: string,
  center?: AiCenter,
  setup?: (fake: ReturnType<typeof createFakeAiCenter>) => void,
) {
  const fake = createFakeAiCenter(center)
  setup?.(fake)
  render(
    <AiCenterProvider services={fake.services}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/painel/ia/provedores" element={<ProvidersPage />} />
          <Route path="/painel/ia/modelos" element={<ModelsPage />} />
          <Route path="/painel/ia/prompts" element={<PromptsPage />} />
          <Route path="/painel/ia/consumo" element={<ConsumptionPage />} />
          <Route path="/painel/ia/precos" element={<PricesPage />} />
        </Routes>
      </MemoryRouter>
    </AiCenterProvider>,
  )
  return fake
}

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('Prompts', () => {
  it('mostra o prompt padrão do uso, salva o texto editado e volta ao padrão', async () => {
    const fake = renderAt('/painel/ia/prompts')
    const editor = await screen.findByLabelText('Prompt de sistema')
    expect(editor).toHaveValue('Você é o assistente da Domínia.')
    expect(screen.getByText('Prompt padrão do uso')).toBeInTheDocument()

    await userEvent.clear(editor)
    await userEvent.type(editor, 'Responda sempre em tópicos.')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar prompt' }))
    expect(await screen.findByText(/Padrão do sistema: prompt salvo/)).toBeInTheDocument()
    expect(fake.server.center.prompts).toMatchObject([
      { purpose: 'padrao', text: 'Responda sempre em tópicos.' },
    ])
    expect(await screen.findByText('Editado na Central')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Voltar ao padrão' }))
    expect(await screen.findByText(/voltou ao prompt padrão/)).toBeInTheDocument()
    await waitFor(() =>
      expect(screen.getByLabelText('Prompt de sistema')).toHaveValue('Você é o assistente da Domínia.'),
    )
    expect(await screen.findByText('Voltou ao padrão')).toBeInTheDocument()
  })

  it('uso sem prompt próprio explica o que vale; texto do histórico volta ao editor', async () => {
    renderAt('/painel/ia/prompts', undefined, (fake) => {
      fake.server.promptHistory = [
        { id: 1, occurredAt: '2026-12-01T10:00:00Z', kind: 'texto', text: 'Versão antiga.' },
      ]
    })
    await userEvent.selectOptions(await screen.findByLabelText('Uso da IA'), 'propostas.resumo')
    expect(screen.getByText('Sem prompt próprio')).toBeInTheDocument()
    expect(screen.getByLabelText('Prompt de sistema')).toHaveValue('')
    expect(screen.getByRole('button', { name: 'Salvar prompt' })).toBeDisabled()
    await userEvent.click(await screen.findByRole('button', { name: 'Usar este texto' }))
    expect(screen.getByLabelText('Prompt de sistema')).toHaveValue('Versão antiga.')
    expect(screen.getByRole('button', { name: 'Salvar prompt' })).toBeEnabled()
  })
})

describe('Preços', () => {
  it('lista a tabela, avisa modelo sem preço e cadastra um novo', async () => {
    const fake = renderAt('/painel/ia/precos')
    expect(await screen.findByText('gpt-a')).toBeInTheDocument()
    expect(screen.getByText(/Sem preço na tabela.*OpenAI · gpt-b/)).toBeInTheDocument()

    const form = screen
      .getByRole('heading', { name: 'Cadastrar preço' })
      .closest('.ai-section') as HTMLElement
    await userEvent.type(within(form).getByLabelText('Início do código do modelo'), 'gpt-b')
    await userEvent.type(within(form).getByLabelText('Entrada (US$ por 1M de tokens)'), '0,5')
    await userEvent.type(within(form).getByLabelText('Saída (US$ por 1M de tokens)'), '2')
    await userEvent.click(within(form).getByRole('button', { name: 'Cadastrar preço' }))
    expect(await screen.findByText('Preço de OpenAI salvo.')).toBeInTheDocument()
    expect(fake.server.center.prices.map((p) => p.modelPrefix)).toEqual(['gpt-a', 'gpt-b'])
    await waitFor(() => expect(screen.queryByText(/Sem preço na tabela/)).not.toBeInTheDocument())
  })

  it('valor inválido não sai da tela; editar e apagar', async () => {
    const fake = renderAt('/painel/ia/precos')
    await userEvent.click(await screen.findByRole('button', { name: 'Editar preço de gpt-a' }))
    const input = screen.getByLabelText('Entrada (US$ por 1M de tokens)')
    expect(input).toHaveValue('2')
    expect(screen.getByLabelText('Início do código do modelo')).toBeDisabled()
    await userEvent.clear(input)
    await userEvent.type(input, 'caro')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar preço' }))
    expect(await screen.findByText(/Informe os preços/)).toBeInTheDocument()
    expect(fake.server.calls.some((c) => c.startsWith('price:'))).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Apagar preço de gpt-a' }))
    expect(await screen.findByText('Preço apagado.')).toBeInTheDocument()
    expect(fake.server.center.prices).toEqual([])
  })
})

describe('Consumo', () => {
  it('totais em dólar e real, alerta de 80% do orçamento e quebra por uso e modelo', async () => {
    renderAt('/painel/ia/consumo')
    expect(await screen.findByText('Este mês')).toBeInTheDocument()
    expect(screen.getAllByText('US$ 8,40').length).toBeGreaterThan(0)
    expect(screen.getByText(/R\$\s*42,00/, { selector: '.ai-stat p' })).toBeInTheDocument()
    expect(screen.getByText(/passou de 80% do orçamento/)).toBeInTheDocument()
    expect(screen.getByText(/1 chamada\(s\) do mês ficaram sem custo estimado/)).toBeInTheDocument()
    expect(Number(screen.getByRole('meter', { name: 'Uso do orçamento' }).getAttribute('value'))).toBeCloseTo(
      0.84,
    )
    const byPurpose = screen
      .getByRole('heading', { name: 'Por uso, neste mês' })
      .closest('section') as HTMLElement
    expect(await within(byPurpose).findByText('Resumo de propostas')).toBeInTheDocument()
    const byModel = screen
      .getByRole('heading', { name: 'Por modelo, neste mês' })
      .closest('section') as HTMLElement
    expect(within(byModel).getByText('OpenAI · gpt-a')).toBeInTheDocument()
  })

  it('orçamento estourado com bloqueio avisa que as chamadas param', async () => {
    renderAt('/painel/ia/consumo', undefined, (fake) => {
      fake.server.report = sampleReport({ budget: { monthlyUsd: 5, block: true, usdBrl: 5 } })
    })
    expect(await screen.findByText(/As chamadas de IA estão bloqueadas/)).toBeInTheDocument()
  })

  it('salva o orçamento validado', async () => {
    const fake = renderAt('/painel/ia/consumo')
    const field = await screen.findByLabelText('Orçamento do mês (US$)')
    expect(field).toHaveValue('10')
    await userEvent.clear(field)
    await userEvent.click(screen.getByLabelText(/Bloquear as chamadas/))
    await userEvent.click(screen.getByRole('button', { name: 'Salvar orçamento' }))
    expect(
      await screen.findByText(/Para bloquear ao atingir o orçamento, defina o orçamento/),
    ).toBeInTheDocument()
    await userEvent.type(screen.getByLabelText('Orçamento do mês (US$)'), '25,5')
    await userEvent.click(screen.getByRole('button', { name: 'Salvar orçamento' }))
    expect(await screen.findByText('Orçamento salvo.')).toBeInTheDocument()
    expect(fake.server.calls).toContain('budget:25.5:true:5')
  })

  it('extrato com filtro de erros', async () => {
    const fake = renderAt('/painel/ia/consumo')
    const statement = (await screen.findByRole('heading', { name: 'Extrato' })).closest(
      'section',
    ) as HTMLElement
    expect(await within(statement).findAllByRole('row')).toHaveLength(3)
    await userEvent.click(within(statement).getByLabelText('Só chamadas com erro'))
    await waitFor(() => expect(within(statement).getAllByRole('row')).toHaveLength(2))
    expect(within(statement).getByText('O provedor limitou o uso.')).toBeInTheDocument()
    expect(fake.server.calls).toContain('calls:*:erros')
  })
})

describe('Provedores e modelos: transcrição e preço', () => {
  it('marca quem transcreve e mostra o preço de cada modelo no catálogo', async () => {
    renderAt('/painel/ia/provedores', sampleCenter())
    const openai = (await screen.findByRole('heading', { name: 'OpenAI' })).closest(
      '.ai-provider',
    ) as HTMLElement
    expect(within(openai).getByText('Transcreve áudio')).toBeInTheDocument()
    const anthropic = screen
      .getByRole('heading', { name: 'Anthropic' })
      .closest('.ai-provider') as HTMLElement
    expect(within(anthropic).queryByText('Transcreve áudio')).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Transcrição de áudio' })).toBeInTheDocument()
  })

  it('catálogo mostra preço ou "sem preço"', async () => {
    renderAt('/painel/ia/modelos')
    expect(await screen.findByText('US$ 2,00 entrada · US$ 10,00 saída')).toBeInTheDocument()
    expect(screen.getByText('sem preço')).toBeInTheDocument()
  })
})

describe('DictationButton', () => {
  class FakeRecorder {
    static last: FakeRecorder
    mimeType = 'audio/webm'
    stream = { getTracks: () => [{ stop: vi.fn() }] }
    ondataavailable: ((event: { data: Blob }) => void) | null = null
    onstop: (() => void) | null = null
    constructor() {
      FakeRecorder.last = this
    }
    start() {}
    stop() {
      this.ondataavailable?.({ data: new Blob(['fala'], { type: 'audio/webm' }) })
      this.onstop?.()
    }
  }

  beforeEach(() => {
    vi.stubGlobal('MediaRecorder', FakeRecorder)
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: { getUserMedia: vi.fn().mockResolvedValue({}) },
    })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('grava, transcreve pelo uso e entrega o texto', async () => {
    const fake = createFakeAiCenter()
    const onText = vi.fn()
    render(
      <AiCenterProvider services={fake.services}>
        <DictationButton purpose="reunioes.ata" onText={onText} />
      </AiCenterProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ditar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Parar e transcrever' }))
    await waitFor(() => expect(onText).toHaveBeenCalledWith('olá, isto é um teste'))
    expect(fake.server.calls).toEqual(['transcribe:reunioes.ata:4'])
  })

  it('microfone negado: explica', async () => {
    ;(navigator.mediaDevices.getUserMedia as ReturnType<typeof vi.fn>).mockRejectedValue(new Error('negado'))
    render(
      <AiCenterProvider services={createFakeAiCenter().services}>
        <DictationButton onText={vi.fn()} />
      </AiCenterProvider>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Ditar' }))
    expect(await screen.findByText(/Sem acesso ao microfone/)).toBeInTheDocument()
  })
})
