import { describe, expect, it } from 'vitest'
import { EMPTY_INTAKE_DRAFT } from '../domain/intake'
import { createFakeClients, intake } from '../testing/fakes'

const valid = {
  ...EMPTY_INTAKE_DRAFT,
  name: 'Marketing Exemplo Ltda',
  document: '11222333000181',
  email: 'contato@exemplo.com',
  repName: 'Maria Exemplo',
  repDocument: '52998224725',
}

describe('casos de uso da ficha', () => {
  it('envia a ficha conferida, junto do campo-armadilha', async () => {
    const fake = createFakeClients()
    const result = await fake.services.intake.submit({ ...valid, email: ' Contato@Exemplo.com ' }, '')
    expect(result.ok).toBe(true)
    expect(fake.intake.submitted[0]).toMatchObject({ draft: { email: 'contato@exemplo.com' }, honeypot: '' })
  })

  it('não envia ficha inválida', async () => {
    const fake = createFakeClients()
    const result = await fake.services.intake.submit({ ...valid, document: '123' }, '')
    expect(result.ok).toBe(false)
    expect(fake.intake.submitted).toHaveLength(0)
  })

  it('converte e descarta pela fila', async () => {
    const fake = createFakeClients([], [], [intake({ id: 'a' }), intake({ id: 'b' })])
    expect(await fake.services.intake.convert('a')).toEqual({ ok: true, value: 'client-from-intake' })
    await fake.services.intake.discard('b', '  Duplicada  ')
    expect(fake.intake.calls).toEqual(['convert:a', 'discard:b:Duplicada'])
  })
})
