import { describe, expect, it } from 'vitest'
import { EMPTY_INTAKE_DRAFT, type IntakeDraft } from './intake'
import { parseIntakeDraft } from './intake-validation'

const company = (patch: Partial<IntakeDraft> = {}): IntakeDraft => ({
  ...EMPTY_INTAKE_DRAFT,
  name: 'Marketing Exemplo Ltda',
  document: '11.222.333/0001-81',
  email: 'Contato@Exemplo.com',
  repName: 'Maria Exemplo',
  repDocument: '529.982.247-25',
  ...patch,
})

describe('parseIntakeDraft', () => {
  it('aceita a ficha completa e normaliza', () => {
    expect(parseIntakeDraft(company({ zip: '12242-100', state: 'sp' }))).toMatchObject({
      ok: true,
      value: {
        document: '11222333000181',
        email: 'contato@exemplo.com',
        repDocument: '52998224725',
        zip: '12242100',
        state: 'SP',
      },
    })
  })

  it.each([
    [{ name: ' ' }, 'Informe a razão social.'],
    [{ document: '' }, 'Informe o CNPJ ou o CPF.'],
    [{ document: '11222333000182' }, 'CPF ou CNPJ inválido. Confira os números.'],
    [{ document: '529.982.247-25' }, 'Para empresa, informe o CNPJ.'],
    [{ email: '' }, 'Informe o e-mail.'],
    [{ email: 'sem-arroba' }, 'E-mail inválido.'],
    [{ repName: '' }, 'Informe o nome do representante legal.'],
    [{ repDocument: '' }, 'Informe o CPF do representante legal.'],
    [{ repDocument: '111.111.111-11' }, 'CPF do representante inválido. Confira os números.'],
    [{ zip: '123' }, 'CEP inválido (8 números).'],
    [{ message: 'a'.repeat(2001) }, 'O recado aceita até 2000 caracteres.'],
  ])('recusa %j', (patch, message) => {
    const result = parseIntakeDraft(company(patch))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toBe(message)
  })

  it('pessoa física: CPF e sem representante', () => {
    const result = parseIntakeDraft({
      ...EMPTY_INTAKE_DRAFT,
      kind: 'pessoa',
      name: 'Ana Souza',
      document: '529.982.247-25',
      email: 'ana@exemplo.com',
    })
    expect(result.ok).toBe(true)
    const wrong = parseIntakeDraft({
      ...EMPTY_INTAKE_DRAFT,
      kind: 'pessoa',
      name: 'Ana',
      document: '11222333000181',
      email: 'ana@exemplo.com',
    })
    expect(wrong.ok).toBe(false)
  })
})
