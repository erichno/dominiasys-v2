import { describe, expect, it } from 'vitest'
import { EMPTY_PROPOSAL_DRAFT } from './proposal'
import { checkSendable, itemFromInput, parseProposalDraft } from './validation'
import { item } from '../testing/fakes'

const draft = { ...EMPTY_PROPOSAL_DRAFT, clientId: 'c1', title: ' Portal ', items: [item()] }

describe('parseProposalDraft', () => {
  it('normaliza e aceita uma proposta completa', () => {
    expect(parseProposalDraft({ ...draft, validUntil: '2026-12-31' })).toMatchObject({
      ok: true,
      value: { title: 'Portal', validUntil: '2026-12-31' },
    })
  })

  it('exige cliente e título', () => {
    expect(parseProposalDraft({ ...draft, clientId: '' })).toMatchObject({
      error: { code: 'client-required' },
    })
    expect(parseProposalDraft({ ...draft, title: ' ' })).toMatchObject({ error: { code: 'required' } })
  })

  it('recusa data inexistente', () => {
    expect(parseProposalDraft({ ...draft, validUntil: '2026-02-31' })).toMatchObject({
      error: { code: 'date-invalid' },
    })
    expect(parseProposalDraft({ ...draft, validUntil: 'amanhã' })).toMatchObject({
      error: { code: 'date-invalid' },
    })
  })

  it('aponta o item com problema', () => {
    expect(parseProposalDraft({ ...draft, items: [item({ title: '' })] })).toMatchObject({
      error: { code: 'required', message: 'Informe o nome do item 1.' },
    })
    expect(parseProposalDraft({ ...draft, items: [item(), item({ quantity: 0 })] })).toMatchObject({
      error: { code: 'quantity-invalid', message: 'Item 2: a quantidade precisa ser maior que zero.' },
    })
  })

  it('o desconto não passa do valor inicial', () => {
    expect(
      parseProposalDraft({ ...draft, items: [item({ unitCents: 10000 })], discountCents: 10001 }),
    ).toMatchObject({
      error: { code: 'discount-too-big' },
    })
    expect(
      parseProposalDraft({ ...draft, items: [item({ unitCents: 10000 })], discountCents: 10000 }),
    ).toMatchObject({
      ok: true,
    })
  })
})

describe('checkSendable', () => {
  it('exige itens com valor', () => {
    expect(checkSendable({ ...draft, items: [] })).toMatchObject({ error: { code: 'no-items' } })
    expect(checkSendable({ ...draft, items: [item({ unitCents: 0 })] })).toMatchObject({
      error: { code: 'no-value' },
    })
    expect(checkSendable(draft)).toMatchObject({ ok: true })
  })
})

describe('itemFromInput', () => {
  it('lê quantidade e valor como a pessoa digita', () => {
    expect(
      itemFromInput({
        line: 'solutions',
        billing: 'unico',
        title: 'x',
        description: '',
        quantity: '1,5',
        unitPrice: '1.500,00',
      }),
    ).toMatchObject({ ok: true, value: { quantity: 1.5, unitCents: 150000 } })
    expect(
      itemFromInput({
        line: 'solutions',
        billing: 'unico',
        title: 'x',
        description: '',
        quantity: '1',
        unitPrice: 'abc',
      }),
    ).toMatchObject({ ok: false })
  })
})
