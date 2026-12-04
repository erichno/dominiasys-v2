import { createFakeAiCenter } from '../testing/fakes'

describe('casos de uso do console da IA', () => {
  it('prompt inválido não vai ao servidor; válido salva aparado e entra no histórico', async () => {
    const { services, server } = createFakeAiCenter()
    expect((await services.prompts.save('padrao', '  ')).ok).toBe(false)
    expect(await services.prompts.save('padrao', ' Novo prompt ')).toEqual({ ok: true, value: undefined })
    expect(server.center.prompts).toMatchObject([{ purpose: 'padrao', text: 'Novo prompt' }])
    await services.prompts.reset('padrao')
    expect(server.center.prompts).toEqual([])
    const history = await services.prompts.history('padrao')
    expect(history.ok && history.value.map((h) => h.kind)).toEqual(['padrao', 'texto'])
  })

  it('preço e orçamento só chegam ao servidor validados', async () => {
    const { services, server } = createFakeAiCenter()
    const draft = {
      provider: 'openai',
      modelPrefix: 'gpt-b',
      input: 'x',
      output: '1',
      free: false,
      note: '',
      sourceUrl: '',
      checkedOn: '2026-12-01',
    }
    expect((await services.prices.save(draft)).ok).toBe(false)
    expect((await services.prices.save({ ...draft, input: '0,5' })).ok).toBe(true)
    expect((await services.consumption.saveBudget({ monthly: '', block: true, usdBrl: '5' })).ok).toBe(false)
    expect((await services.consumption.saveBudget({ monthly: '20', block: true, usdBrl: '5,2' })).ok).toBe(
      true,
    )
    expect(server.calls.filter((c) => c.startsWith('price') || c.startsWith('budget'))).toEqual([
      'price:openai/gpt-b',
      'budget:20:true:5.2',
    ])
  })

  it('transcrição: áudio vazio ou grande demais é recusado antes de subir', async () => {
    const { services, server } = createFakeAiCenter()
    expect((await services.transcription.transcribe(new Blob([]))).ok).toBe(false)
    const big = { size: 25 * 1024 * 1024 + 1 } as Blob
    expect((await services.transcription.transcribe(big)).ok).toBe(false)
    const result = await services.transcription.transcribe(new Blob(['fala']), 'reunioes.ata')
    expect(result).toMatchObject({ ok: true, value: { text: 'olá, isto é um teste' } })
    expect(server.calls).toEqual(['transcribe:reunioes.ata:4'])
  })
})
