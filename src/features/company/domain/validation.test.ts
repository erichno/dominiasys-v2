import { describe, expect, it } from 'vitest'
import { EMPTY_COMPANY, type CompanyProfile } from './company'
import { parseCompanyProfile } from './validation'

const draft = (patch: Partial<CompanyProfile> = {}): CompanyProfile => ({ ...EMPTY_COMPANY, ...patch })

describe('parseCompanyProfile', () => {
  it('aceita o perfil vazio (ainda por preencher)', () => {
    expect(parseCompanyProfile(EMPTY_COMPANY).ok).toBe(true)
  })

  it('normaliza e guarda só os dígitos', () => {
    const result = parseCompanyProfile(
      draft({
        document: '11.222.333/0001-81',
        zip: '12246-875',
        state: 'sp',
        email: ' Contato@Dominia.com ',
      }),
    )
    expect(result).toMatchObject({
      ok: true,
      value: { document: '11222333000181', zip: '12246875', state: 'SP', email: 'contato@dominia.com' },
    })
  })

  it.each([
    [{ document: '123' }, 'CNPJ inválido. Confira os números.'],
    [{ document: '11222333000182' }, 'CNPJ inválido. Confira os números.'],
    [{ repDocument: '111.111.111-11' }, 'CPF do representante inválido. Confira os números.'],
    [{ zip: '123' }, 'CEP inválido (8 números).'],
    [{ state: 'XX' }, 'UF inválida (ex.: SP).'],
    [{ email: 'sem-arroba' }, 'E-mail inválido.'],
  ])('recusa %j', (patch, message) => {
    const result = parseCompanyProfile(draft(patch))
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.message).toBe(message)
  })
})
