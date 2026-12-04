import { createFakeAiCenter, sampleCenter } from '../testing/fakes'

const GPT_A = { provider: 'openai', modelId: 'gpt-a' }

describe('casos de uso da Central de IA', () => {
  it('conectar valida a chave antes de chamar o servidor', async () => {
    const { services, server } = createFakeAiCenter()
    expect(await services.center.connect('anthropic', 'chave com espaço')).toMatchObject({ ok: false })
    expect(server.calls).toEqual([])
    expect(await services.center.connect('anthropic', ' sk-ant-12345678 ')).toEqual({
      ok: true,
      value: { models: 1, droppedPurposes: [] },
    })
    expect(server.calls).toEqual(['connect:anthropic:sk-ant-12345678'])
  })

  it('não desabilita modelo em uso; habilitar passa direto', async () => {
    const center = sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] })
    const { services, server } = createFakeAiCenter(center)
    expect(await services.center.setModelEnabled(center, GPT_A, false)).toMatchObject({
      ok: false,
      error: { code: 'model-in-use' },
    })
    await services.center.setModelEnabled(center, GPT_A, true)
    expect(server.calls).toEqual(['enable:gpt-a:true'])
  })

  it('só escolhe modelo disponível; voltar ao padrão sempre pode', async () => {
    const center = sampleCenter()
    const { services, server } = createFakeAiCenter(center)
    expect(
      await services.center.assign(center, 'padrao', { provider: 'anthropic', modelId: 'x' }),
    ).toMatchObject({
      ok: false,
    })
    await services.center.assign(center, 'padrao', GPT_A)
    await services.center.assign(center, 'propostas.resumo', null)
    expect(server.calls).toEqual(['assign:padrao:gpt-a', 'assign:propostas.resumo:padrao'])
  })

  it('disponibilidade: pergunta pelo padrão quando o uso não é dito', async () => {
    const { services, server } = createFakeAiCenter(
      sampleCenter({ assignments: [{ purpose: 'padrao', model: GPT_A }] }),
    )
    expect(await services.availability.isAvailable()).toEqual({ ok: true, value: true })
    expect(await services.availability.isAvailable('propostas.resumo')).toEqual({ ok: true, value: true })
    expect(server.calls).toEqual(['available:padrao', 'available:propostas.resumo'])
  })

  it('devolve o erro do servidor sem esconder', async () => {
    const { services, server } = createFakeAiCenter()
    server.fail = true
    expect(await services.center.load()).toMatchObject({ ok: false, error: { code: 'forbidden' } })
    expect(await services.center.refreshModels('openai')).toMatchObject({ ok: false })
  })
})
