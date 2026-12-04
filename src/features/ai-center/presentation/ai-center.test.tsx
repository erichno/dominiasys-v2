// @vitest-environment jsdom
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AiCenterProvider } from './AiCenterProvider'
import ModelsPage from './ModelsPage'
import ProvidersPage from './ProvidersPage'
import { useAiAvailable } from './use-ai-available'
import type { AiCenter } from '../domain/ai-center'
import { createFakeAiCenter, sampleCenter } from '../testing/fakes'

const GPT_A = { provider: 'openai', modelId: 'gpt-a' }

function renderAt(path: string, center?: AiCenter) {
  const fake = createFakeAiCenter(center)
  render(
    <AiCenterProvider services={fake.services}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/painel/ia/provedores" element={<ProvidersPage />} />
          <Route path="/painel/ia/modelos" element={<ModelsPage />} />
        </Routes>
      </MemoryRouter>
    </AiCenterProvider>,
  )
  return fake
}

const card = (name: string) => screen.getByRole('heading', { name }).closest('.ai-provider') as HTMLElement

beforeEach(() => {
  vi.spyOn(window, 'confirm').mockReturnValue(true)
})
afterEach(() => vi.restoreAllMocks())

describe('Provedores e chaves', () => {
  it('mostra quem está conectado, a ponta da chave e o modelo padrão', async () => {
    renderAt('/painel/ia/provedores', sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }))
    await screen.findByRole('heading', { name: 'OpenAI' })
    expect(within(card('OpenAI')).getByText('Conectado')).toBeInTheDocument()
    expect(within(card('OpenAI')).getByText('•••• abcd')).toBeInTheDocument()
    expect(within(card('Anthropic')).getByText('Sem chave')).toBeInTheDocument()
    expect(screen.getByText('OpenAI · gpt-a')).toBeInTheDocument()
  })

  it('conecta um provedor com a chave colada', async () => {
    const fake = renderAt('/painel/ia/provedores')
    await screen.findByRole('heading', { name: 'Anthropic' })
    const anthropic = card('Anthropic')
    await userEvent.type(within(anthropic).getByLabelText('Chave de API'), 'sk-ant-12345678')
    await userEvent.click(within(anthropic).getByRole('button', { name: 'Conectar' }))
    expect(await screen.findByText('Anthropic: 1 modelo encontrado.')).toBeInTheDocument()
    expect(fake.server.calls).toContain('connect:anthropic:sk-ant-12345678')
    await waitFor(() => expect(within(card('Anthropic')).getByText('Conectado')).toBeInTheDocument())
  })

  it('chave inválida não sai da tela', async () => {
    const fake = renderAt('/painel/ia/provedores')
    await screen.findByRole('heading', { name: 'Anthropic' })
    await userEvent.type(within(card('Anthropic')).getByLabelText('Chave de API'), 'com espaço')
    await userEvent.click(within(card('Anthropic')).getByRole('button', { name: 'Conectar' }))
    expect(await screen.findByText(/espaços ou caracteres estranhos/)).toBeInTheDocument()
    expect(fake.server.calls.filter((c) => c.startsWith('connect'))).toEqual([])
  })

  it('avisa quando o modelo de um uso sumiu do provedor', async () => {
    const fake = renderAt(
      '/painel/ia/provedores',
      sampleCenter({
        assignments: [{ purpose: 'propostas.resumo', model: { provider: 'openai', modelId: 'gpt-b' } }],
      }),
    )
    fake.server.catalog.openai = ['gpt-a']
    await screen.findByRole('heading', { name: 'OpenAI' })
    await userEvent.click(within(card('OpenAI')).getByRole('button', { name: 'Atualizar modelos' }))
    expect(await screen.findByText(/Resumo de propostas não existe mais no provedor/)).toBeInTheDocument()
  })

  it('desconecta depois de confirmar', async () => {
    const fake = renderAt('/painel/ia/provedores')
    await screen.findByRole('heading', { name: 'OpenAI' })
    await userEvent.click(within(card('OpenAI')).getByRole('button', { name: 'Desconectar' }))
    expect(window.confirm).toHaveBeenCalled()
    expect(await screen.findByText('OpenAI desconectado. A chave foi apagada.')).toBeInTheDocument()
    expect(fake.server.calls).toContain('disconnect:openai')
  })
})

describe('Modelos', () => {
  it('sem provedor conectado, manda conectar primeiro', async () => {
    renderAt('/painel/ia/modelos', sampleCenter({ providers: [], models: [] }))
    expect(await screen.findByText('Nenhum provedor conectado')).toBeInTheDocument()
  })

  it('escolhe o modelo padrão e o uso passa a herdá-lo', async () => {
    const fake = renderAt('/painel/ia/modelos')
    const select = await screen.findByLabelText('Modelo para Padrão do sistema')
    expect(screen.getAllByText('Sem IA')).toHaveLength(2)
    await userEvent.selectOptions(select, 'openai/gpt-a')
    expect(await screen.findByText('Padrão do sistema: OpenAI · gpt-a.')).toBeInTheDocument()
    expect(fake.server.calls).toContain('assign:padrao:gpt-a')
    const row = screen.getByText('Resumo de propostas').closest('tr') as HTMLElement
    await waitFor(() => expect(within(row).getByText('Padrão')).toBeInTheDocument())
  })

  it('modelo próprio para um uso, e voltar ao padrão', async () => {
    const fake = renderAt(
      '/painel/ia/modelos',
      sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }),
    )
    const select = await screen.findByLabelText('Modelo para Resumo de propostas')
    await userEvent.selectOptions(select, 'openai/gpt-b')
    await screen.findByText('Resumo de propostas: OpenAI · gpt-b.')
    await userEvent.selectOptions(screen.getByLabelText('Modelo para Resumo de propostas'), '')
    expect(await screen.findByText('Resumo de propostas: usa o padrão.')).toBeInTheDocument()
    expect(fake.server.calls).toEqual(
      expect.arrayContaining(['assign:propostas.resumo:gpt-b', 'assign:propostas.resumo:padrao']),
    )
  })

  it('modelo em uso não pode ser desabilitado; os demais sim', async () => {
    const fake = renderAt(
      '/painel/ia/modelos',
      sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }),
    )
    const inUse = await screen.findByRole('checkbox', { name: 'gpt-a' })
    expect(inUse).toBeDisabled()
    expect(screen.getByText('em uso: Padrão do sistema')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('checkbox', { name: 'gpt-b' }))
    await waitFor(() => expect(fake.server.calls).toContain('enable:gpt-b:false'))
    await waitFor(() => expect(screen.getByRole('checkbox', { name: 'gpt-b' })).not.toBeChecked())
  })

  it('testa o modelo que responde pelo uso', async () => {
    renderAt('/painel/ia/modelos', sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }))
    const row = (await screen.findByText('Padrão do sistema')).closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Testar' }))
    expect(await within(row).findByText('Respondeu “OK” em 321 ms')).toBeInTheDocument()
  })

  it('testa se o modelo lê imagens', async () => {
    const fake = renderAt(
      '/painel/ia/modelos',
      sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }),
    )
    const row = (await screen.findByText('Padrão do sistema')).closest('tr') as HTMLElement
    await userEvent.click(within(row).getByRole('button', { name: 'Testar imagem' }))
    expect(
      await within(row).findByText('Imagem: respondeu “Vermelho” em 321 ms (a imagem de teste é vermelha)'),
    ).toBeInTheDocument()
    expect(fake.server.calls).toContain('test-image:gpt-a')
  })
})

describe('useAiAvailable (para toda a aplicação)', () => {
  function Probe({ purpose }: { purpose: string }) {
    return <p>IA: {useAiAvailable(purpose)}</p>
  }

  it('diz se a IA atende o uso, sem expor o modelo', async () => {
    const fake = createFakeAiCenter(sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }))
    render(
      <AiCenterProvider services={fake.services}>
        <Probe purpose="propostas.resumo" />
      </AiCenterProvider>,
    )
    expect(screen.getByText('IA: checking')).toBeInTheDocument()
    expect(await screen.findByText('IA: available')).toBeInTheDocument()
  })

  it('sem modelo, indisponível', async () => {
    const fake = createFakeAiCenter()
    render(
      <AiCenterProvider services={fake.services}>
        <Probe purpose="padrao" />
      </AiCenterProvider>,
    )
    expect(await screen.findByText('IA: unavailable')).toBeInTheDocument()
  })
})
