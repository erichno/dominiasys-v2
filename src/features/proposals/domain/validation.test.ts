import { describe, expect, it } from 'vitest'
import { EMPTY_PROPOSAL_DRAFT } from './proposal'
import { checkSendable, itemFromInput, parseProposalDraft } from './validation'
import { item, step } from '../testing/fakes'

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

describe('plano alternativo e texto da proposta', () => {
  it('guarda a marca de plano alternativo e o texto', () => {
    const result = parseProposalDraft({
      ...draft,
      body: '  # Condições  ',
      items: [item({ alternative: true })],
    })
    expect(result).toMatchObject({ ok: true, value: { body: '# Condições', items: [{ alternative: true }] } })
  })

  it('o desconto é limitado ao valor dos itens fixos (planos não contam)', () => {
    const result = parseProposalDraft({
      ...draft,
      discountCents: 100,
      items: [item({ billing: 'mensal', unitCents: 90000, alternative: true })],
    })
    expect(result).toMatchObject({ ok: false, error: { code: 'discount-too-big' } })
  })

  it('texto acima do limite é recusado', () => {
    expect(parseProposalDraft({ ...draft, body: 'a'.repeat(100001) })).toMatchObject({ ok: false })
  })

  it('campo a preencher no texto bloqueia o envio', () => {
    expect(checkSendable({ ...draft, body: 'Hora: [preencher: Valor da hora adicional]' })).toMatchObject({
      ok: false,
      error: { code: 'pending-fields' },
    })
    expect(checkSendable({ ...draft, summary: 'Cliente [preencher: Nome]' })).toMatchObject({ ok: false })
    expect(checkSendable({ ...draft, body: 'Tudo certo.' })).toMatchObject({ ok: true })
  })

  it('lê o plano alternativo digitado no editor', () => {
    expect(
      itemFromInput({
        line: 'solutions',
        billing: 'mensal',
        title: 'Plano',
        description: '',
        quantity: '1',
        unitPrice: '600,00',
        alternative: true,
      }),
    ).toMatchObject({ ok: true, value: { alternative: true, unitCents: 60000 } })
  })
})

describe('etapas do item', () => {
  const withSteps = (steps = [step()], extra = {}) => ({
    ...draft,
    items: [item({ alternative: true, steps, ...extra })],
  })

  it('normaliza o item: com etapas, o valor próprio dele não conta', () => {
    const result = parseProposalDraft(
      withSteps([step({ title: ' Levantamento ', quantity: 1.555 })], {
        billing: 'mensal',
        quantity: 7,
        unitCents: 12345,
      }),
    )
    expect(result).toMatchObject({
      ok: true,
      value: {
        items: [
          {
            billing: 'unico',
            quantity: 1,
            unitCents: 0,
            alternative: true,
            steps: [{ title: 'Levantamento', quantity: 1.56 }],
          },
        ],
      },
    })
  })

  it('aponta item e etapa com problema', () => {
    expect(parseProposalDraft(withSteps([step({ title: ' ' })]))).toMatchObject({
      ok: false,
      error: { code: 'required', message: 'Informe o nome da etapa 1 do item 1.' },
    })
    expect(parseProposalDraft(withSteps([step(), step({ quantity: 0 })]))).toMatchObject({
      ok: false,
      error: {
        code: 'quantity-invalid',
        message: 'Item 1, etapa 2: a quantidade precisa ser maior que zero.',
      },
    })
    expect(parseProposalDraft(withSteps([step({ unitCents: -1 })]))).toMatchObject({
      error: { code: 'price-invalid' },
    })
    expect(parseProposalDraft(withSteps([step({ description: 'a'.repeat(4001) })]))).toMatchObject({
      error: { code: 'too-long' },
    })
  })

  it('limita a quantidade de etapas por item', () => {
    const many = Array.from({ length: 61 }, () => step())
    expect(parseProposalDraft(withSteps(many))).toMatchObject({ error: { code: 'too-many-steps' } })
    expect(parseProposalDraft(withSteps(many.slice(0, 60)))).toMatchObject({ ok: true })
  })

  it('a descrição do item aceita até 8.000 caracteres', () => {
    expect(parseProposalDraft({ ...draft, items: [item({ description: 'a'.repeat(8000) })] })).toMatchObject({
      ok: true,
    })
    expect(parseProposalDraft({ ...draft, items: [item({ description: 'a'.repeat(8001) })] })).toMatchObject({
      ok: false,
    })
  })

  it('o desconto não passa do valor inicial somado das etapas', () => {
    const fixed = { ...draft, items: [item({ steps: [step({ quantity: 1, unitCents: 10000 })] })] }
    expect(parseProposalDraft({ ...fixed, discountCents: 10000 })).toMatchObject({ ok: true })
    expect(parseProposalDraft({ ...fixed, discountCents: 10001 })).toMatchObject({
      error: { code: 'discount-too-big' },
    })
  })

  it('só envia se alguma etapa tiver valor', () => {
    const zero = { ...draft, items: [item({ steps: [step({ unitCents: 0 })] })] }
    expect(checkSendable(zero)).toMatchObject({ error: { code: 'no-value' } })
    expect(checkSendable({ ...draft, items: [item({ steps: [step()] })] })).toMatchObject({ ok: true })
  })

  it('lê as etapas digitadas no editor', () => {
    const base = {
      line: 'solutions' as const,
      billing: 'unico' as const,
      title: 'Plano',
      description: '',
      quantity: 'x',
      unitPrice: 'lixo',
    }
    // com etapas, os campos do próprio item ficam escondidos e não atrapalham
    expect(
      itemFromInput({
        ...base,
        steps: [{ billing: 'hora', title: 'Dev', description: '', quantity: '20,5', unitPrice: '150,00' }],
      }),
    ).toMatchObject({
      ok: true,
      value: { quantity: 1, unitCents: 0, steps: [{ quantity: 20.5, unitCents: 15000 }] },
    })
    expect(
      itemFromInput({
        ...base,
        steps: [{ billing: 'hora', title: 'Dev', description: '', quantity: '1', unitPrice: 'abc' }],
      }),
    ).toMatchObject({ ok: false, error: { message: 'Etapa 1: valor unitário inválido.' } })
  })
})
