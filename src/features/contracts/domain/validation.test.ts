import { describe, expect, it } from 'vitest'
import {
  checkSendable,
  parseCancelReason,
  parseMilestones,
  parseParams,
  parsePaymentPlan,
  parseContractDraft,
  parseSignature,
  parseTemplateDraft,
} from './validation'
import { contract } from '../testing/fakes'

const { id: _id, ...base } = contract()
const draft = {
  clientId: base.clientId,
  title: ' Contrato ',
  body: 'Texto',
  valueCents: 100,
  monthlyCents: 0,
  startsOn: '2027-01-01',
  endsOn: '2027-12-31',
}

describe('parseContractDraft', () => {
  it('normaliza e aceita', () => {
    expect(parseContractDraft(draft)).toMatchObject({ ok: true, value: { title: 'Contrato' } })
  })

  it('recusa dados inválidos', () => {
    expect(parseContractDraft({ ...draft, clientId: '' })).toMatchObject({
      error: { code: 'client-required' },
    })
    expect(parseContractDraft({ ...draft, title: ' ' })).toMatchObject({ error: { code: 'required' } })
    expect(parseContractDraft({ ...draft, body: '  ' })).toMatchObject({ error: { code: 'required' } })
    expect(parseContractDraft({ ...draft, valueCents: -1 })).toMatchObject({
      error: { code: 'value-invalid' },
    })
    expect(parseContractDraft({ ...draft, startsOn: '2027-02-30' })).toMatchObject({
      error: { code: 'date-invalid' },
    })
    expect(parseContractDraft({ ...draft, endsOn: '2026-12-31' })).toMatchObject({
      error: { code: 'period-invalid' },
    })
  })

  it('vigência pode ficar em aberto', () => {
    expect(parseContractDraft({ ...draft, startsOn: '', endsOn: '' })).toMatchObject({ ok: true })
  })
})

describe('parseTemplateDraft', () => {
  const template = { name: ' Modelo ', description: '', body: 'Olá {{cliente_nome}}', active: true }
  it('aceita variáveis conhecidas', () => {
    expect(parseTemplateDraft(template)).toMatchObject({ ok: true, value: { name: 'Modelo' } })
  })
  it('recusa variável desconhecida, apontando qual', () => {
    expect(parseTemplateDraft({ ...template, body: '{{cliente_nme}}' })).toMatchObject({
      error: { code: 'unknown-variable', message: 'Variável desconhecida no texto: {{cliente_nme}}.' },
    })
    expect(parseTemplateDraft({ ...template, name: '' })).toMatchObject({ ok: false })
  })
})

describe('envio, assinatura e cancelamento', () => {
  it('não envia com campo pendente', () => {
    expect(checkSendable('Tudo certo')).toMatchObject({ ok: true })
    expect(checkSendable('CNPJ [preencher: CNPJ/CPF do cliente]')).toMatchObject({
      error: { code: 'pending-fields' },
    })
  })

  it('assinatura exige quem assinou e data válida', () => {
    expect(parseSignature({ signedBy: ' Ana ', signedOn: '2026-12-04' })).toMatchObject({
      ok: true,
      value: { signedBy: 'Ana' },
    })
    expect(parseSignature({ signedBy: '', signedOn: '' })).toMatchObject({ ok: false })
    expect(parseSignature({ signedBy: 'Ana', signedOn: '2026-13-01' })).toMatchObject({ ok: false })
  })

  it('cancelamento exige motivo', () => {
    expect(parseCancelReason(' ')).toMatchObject({ ok: false })
    expect(parseCancelReason(' Cliente desistiu ')).toEqual({ ok: true, value: 'Cliente desistiu' })
  })
})

describe('marcos, parcelas e parâmetros', () => {
  it('ignora marco totalmente em branco e exige nome nos demais', () => {
    expect(
      parseMilestones([
        { name: ' ', description: '', delivery: '' },
        { name: ' Fundação ', description: 'x', delivery: 'y' },
      ]),
    ).toEqual({ ok: true, value: [{ name: 'Fundação', description: 'x', delivery: 'y' }] })
    expect(parseMilestones([{ name: '', description: 'sem nome', delivery: '' }])).toMatchObject({
      ok: false,
      error: { message: 'Informe o nome do marco 1.' },
    })
  })

  it('confere o plano de pagamento', () => {
    expect(parsePaymentPlan({ installments: 5, firstDueOn: '2026-11-20' }).ok).toBe(true)
    expect(parsePaymentPlan({ installments: 0, firstDueOn: '2026-11-20' }).ok).toBe(false)
    expect(parsePaymentPlan({ installments: 2.5, firstDueOn: '2026-11-20' }).ok).toBe(false)
    expect(parsePaymentPlan({ installments: 5, firstDueOn: '' }).ok).toBe(false)
    expect(parsePaymentPlan({ installments: 5, firstDueOn: '2026-02-30' }).ok).toBe(false)
  })

  it('aceita parâmetros curtos e recusa texto enorme', () => {
    expect(parseParams({ a: ' x ' })).toEqual({ ok: true, value: { a: 'x' } })
    expect(parseParams({ a: 'x'.repeat(1001) }).ok).toBe(false)
  })
})
