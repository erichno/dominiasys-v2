import { describe, expect, it } from 'vitest'
import { createFakeContracts } from '../testing/fakes'

const draft = { name: ' Modelo ', description: '', body: 'Olá {{cliente_nome}}', active: true }

describe('templates use cases', () => {
  it('salva o modelo validado', async () => {
    const { services, templates } = createFakeContracts()
    expect(await services.templates.create(draft)).toEqual({ ok: true, value: 'tpl-new' })
    await services.templates.update('tpl-1', draft)
    expect(templates.calls).toEqual(['templates.create:Modelo', 'templates.update:tpl-1:Modelo'])
  })

  it('não chega ao repositório com variável desconhecida ou nome vazio', async () => {
    const { services, templates } = createFakeContracts()
    expect(await services.templates.create({ ...draft, body: '{{nada}}' })).toMatchObject({
      error: { code: 'unknown-variable' },
    })
    expect(await services.templates.update('tpl-1', { ...draft, name: '' })).toMatchObject({ ok: false })
    expect(templates.calls).toEqual([])
  })
})
