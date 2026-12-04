import { describe, expect, it } from 'vitest'
import { EMPTY_CLIENT_DRAFT, EMPTY_CONTACT_DRAFT } from './client'
import { parseClientDraft, parseContactDraft } from './validation'

const draft = { ...EMPTY_CLIENT_DRAFT, name: 'Acme' }

describe('parseClientDraft', () => {
  it('normaliza os campos', () => {
    const result = parseClientDraft({
      ...draft,
      name: '  Acme Ltda ',
      document: '11.222.333/0001-81',
      email: ' Contato@Acme.com ',
      website: 'acme.com',
      state: 'sp',
    })
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        name: 'Acme Ltda',
        document: '11222333000181',
        email: 'contato@acme.com',
        website: 'https://acme.com',
        state: 'SP',
      }),
    })
  })

  it('aceita CPF válido e recusa dígito verificador errado', () => {
    expect(parseClientDraft({ ...draft, document: '529.982.247-25' })).toMatchObject({ ok: true })
    expect(parseClientDraft({ ...draft, document: '529.982.247-26' })).toMatchObject({
      ok: false,
      error: { code: 'document-invalid' },
    })
    expect(parseClientDraft({ ...draft, document: '123' })).toMatchObject({ ok: false })
  })

  it('exige nome e recusa e-mail, site e UF inválidos', () => {
    expect(parseClientDraft({ ...draft, name: ' ' })).toMatchObject({
      ok: false,
      error: { code: 'required' },
    })
    expect(parseClientDraft({ ...draft, email: 'sem-arroba' })).toMatchObject({
      error: { code: 'email-invalid' },
    })
    expect(parseClientDraft({ ...draft, website: 'javascript:alert(1)' })).toMatchObject({
      error: { code: 'website-invalid' },
    })
    expect(parseClientDraft({ ...draft, state: 'XX' })).toMatchObject({ error: { code: 'state-invalid' } })
  })

  it('campos opcionais vazios continuam vazios', () => {
    expect(parseClientDraft(draft)).toMatchObject({
      ok: true,
      value: { document: '', email: '', website: '' },
    })
  })
})

describe('parseContactDraft', () => {
  it('exige o nome e valida o e-mail', () => {
    expect(parseContactDraft({ ...EMPTY_CONTACT_DRAFT, name: ' Ana ', email: 'ANA@acme.com' })).toMatchObject(
      {
        ok: true,
        value: { name: 'Ana', email: 'ana@acme.com' },
      },
    )
    expect(parseContactDraft(EMPTY_CONTACT_DRAFT)).toMatchObject({ ok: false })
    expect(parseContactDraft({ ...EMPTY_CONTACT_DRAFT, name: 'Ana', email: 'x' })).toMatchObject({
      ok: false,
    })
  })
})
