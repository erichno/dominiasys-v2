import { describe, expect, it } from 'vitest'
import { err } from '@/shared/kernel/result'
import { appError } from '@/shared/kernel/result'
import { createFakeTemplateAssistant, suggestion } from '../testing/fakes'

const catalog = [
  { key: 'cliente_nome', label: 'Nome do cliente', group: 'Cliente' },
  { key: 'data_hoje_extenso', label: 'Data de hoje por extenso', group: 'Contrato' },
]
const pdf = (name = 'contrato.pdf') => new File(['x'], name, { type: 'application/pdf' })

describe('readFile', () => {
  it('lê um PDF e devolve o texto limpo', async () => {
    const { services, reader } = createFakeTemplateAssistant()
    const result = await services.assistant.readFile(pdf())
    expect(result.ok && result.value).toContain('Foro de Curitiba')
    expect(reader.reads).toEqual([{ name: 'contrato.pdf', kind: 'pdf' }])
  })

  it('recusa formato não suportado sem tentar ler', async () => {
    const { services, reader } = createFakeTemplateAssistant()
    const result = await services.assistant.readFile(new File(['x'], 'a.docx'))
    expect(!result.ok && result.error.code).toBe('file-unsupported')
    expect(reader.reads).toEqual([])
  })

  it('repassa a falha da leitura e recusa PDF sem texto (escaneado)', async () => {
    const { services, reader } = createFakeTemplateAssistant()
    reader.fail = true
    const failed = await services.assistant.readFile(pdf())
    expect(!failed.ok && failed.error.code).toBe('pdf-unreadable')
    reader.fail = false
    reader.text = '   '
    const empty = await services.assistant.readFile(pdf())
    expect(!empty.ok && empty.error.code).toBe('source-too-short')
  })
})

describe('suggest', () => {
  const text = 'Contrato entre Acme Ltda e a Domínia. O valor total é R$ 5.000,00. Foro de Curitiba.'

  it('manda tipo, texto limpo e catálogo ao gateway e devolve a sugestão', async () => {
    const { services, gateway } = createFakeTemplateAssistant()
    const result = await services.assistant.suggest('contrato', `  ${text}  `, catalog)
    expect(result.ok && result.value.name).toBe('Prestação de serviços')
    expect(gateway.calls).toEqual([{ kind: 'contrato', text, catalog }])
  })

  it('não chama a IA com texto curto demais', async () => {
    const { services, gateway } = createFakeTemplateAssistant()
    const result = await services.assistant.suggest('contrato', 'curto', catalog)
    expect(!result.ok && result.error.code).toBe('source-too-short')
    expect(gateway.calls).toEqual([])
  })

  it('barra sugestão com variável inexistente, mesmo que o servidor tenha deixado passar', async () => {
    const { services, gateway } = createFakeTemplateAssistant()
    gateway.result = { ok: true, value: suggestion({ body: 'Olá {{inventada}}' }) }
    const result = await services.assistant.suggest('contrato', text, catalog)
    expect(!result.ok && result.error.code).toBe('suggestion-unknown-variable')
  })

  it('repassa o erro do servidor', async () => {
    const { services, gateway } = createFakeTemplateAssistant()
    gateway.result = err(appError('http-422', 'A IA não devolveu o modelo completo.'))
    const result = await services.assistant.suggest('proposta', text, catalog)
    expect(!result.ok && result.error.message).toContain('não devolveu')
  })
})
