import { describe, expect, it } from 'vitest'
import { EMPTY_CONTACT_REQUEST, parseContactRequest, type ContactRequestDraft } from './contact-request'

const valid: ContactRequestDraft = {
  name: '  Ana Souza ',
  company: '',
  email: ' Ana@Exemplo.com ',
  phone: '',
  interest: 'Solutions',
  message: ' Quero automatizar o atendimento. ',
}

describe('parseContactRequest', () => {
  it('apara os textos e aceita o mínimo (nome, e-mail e mensagem)', () => {
    expect(parseContactRequest(valid)).toMatchObject({
      ok: true,
      value: { name: 'Ana Souza', email: 'ana@exemplo.com', message: 'Quero automatizar o atendimento.' },
    })
  })

  it('exige nome, e-mail válido e mensagem', () => {
    expect(parseContactRequest({ ...valid, name: ' ' })).toMatchObject({
      ok: false,
      error: { code: 'required' },
    })
    expect(parseContactRequest({ ...valid, email: '' })).toMatchObject({ ok: false })
    expect(parseContactRequest({ ...valid, email: 'ana@' })).toMatchObject({
      ok: false,
      error: { code: 'email-invalid' },
    })
    expect(parseContactRequest({ ...valid, message: '  ' })).toMatchObject({
      ok: false,
      error: { message: 'Informe o que você quer transformar.' },
    })
  })

  it('interesse fora da lista vira "não escolheu"', () => {
    expect(parseContactRequest({ ...valid, interest: 'Hackear' as never })).toMatchObject({
      ok: true,
      value: { interest: '' },
    })
    expect(parseContactRequest({ ...valid, interest: '' })).toMatchObject({
      ok: true,
      value: { interest: '' },
    })
  })

  it('recusa textos longos demais', () => {
    expect(parseContactRequest({ ...valid, message: 'x'.repeat(2001) })).toMatchObject({
      ok: false,
      error: { code: 'too-long' },
    })
    expect(parseContactRequest({ ...EMPTY_CONTACT_REQUEST })).toMatchObject({ ok: false })
  })
})
