import { describe, expect, it } from 'vitest'
import { EMPTY_PROPOSAL_DRAFT } from '../domain/proposal'
import { createFakeProposals, item, proposal } from '../testing/fakes'

const draft = { ...EMPTY_PROPOSAL_DRAFT, clientId: 'client-1', title: ' Portal ', items: [item()] }

describe('proposals use cases', () => {
  it('salva a proposta validada (cria e edita)', async () => {
    const { services, proposals } = createFakeProposals()
    expect(await services.proposals.save(null, draft)).toEqual({ ok: true, value: 'prop-new-1' })
    expect(await services.proposals.save('prop-1', draft)).toEqual({ ok: true, value: 'prop-1' })
    expect(proposals.calls).toEqual(['save:new:Portal:1', 'save:prop-1:Portal:1'])
  })

  it('não chega ao repositório com dados inválidos', async () => {
    const { services, proposals } = createFakeProposals()
    expect(await services.proposals.save(null, { ...draft, clientId: '' })).toMatchObject({ ok: false })
    expect(await services.proposals.save(null, { ...draft, items: [item({ quantity: 0 })] })).toMatchObject({
      ok: false,
    })
    expect(proposals.calls).toEqual([])
  })

  it('enviar confere os itens da proposta salva antes de mudar a situação', async () => {
    const { services, proposals } = createFakeProposals([
      proposal({ id: 'vazia', items: [] }),
      proposal({ id: 'ok' }),
    ])
    expect(await services.proposals.send('vazia')).toMatchObject({ ok: false, error: { code: 'no-items' } })
    expect(await services.proposals.send('ok')).toMatchObject({ ok: true })
    expect(proposals.calls).toEqual(['get:vazia', 'get:ok', 'setStatus:ok:enviada:'])
  })

  it('aprovar e recusar guardam a anotação aparada', async () => {
    const { services, proposals } = createFakeProposals([proposal({ status: 'enviada' })])
    await services.proposals.approve('prop-1', '  Aceita por e-mail ')
    await services.proposals.decline('prop-1', '')
    expect(proposals.calls).toEqual([
      'get:prop-1',
      'approve:prop-1:Aceita por e-mail:-',
      'setStatus:prop-1:recusada:',
    ])
    expect(await services.proposals.approve('prop-1', 'x'.repeat(1001))).toMatchObject({ ok: false })
  })

  it('devolve o erro do repositório sem esconder', async () => {
    const { services, proposals } = createFakeProposals()
    proposals.fail = true
    expect(await services.proposals.save(null, draft)).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    })
    expect(await services.proposals.reopen('prop-1')).toMatchObject({ ok: false })
  })

  it('lista as opções de cliente', async () => {
    const { services } = createFakeProposals()
    expect(await services.proposals.clientOptions()).toMatchObject({
      ok: true,
      value: [{ name: 'Acme Ltda' }],
    })
  })
})
