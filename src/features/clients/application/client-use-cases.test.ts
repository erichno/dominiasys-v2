import { describe, expect, it } from 'vitest'
import { EMPTY_CLIENT_DRAFT, EMPTY_CONTACT_DRAFT } from '../domain/client'
import { createFakeClients } from '../testing/fakes'

const draft = { ...EMPTY_CLIENT_DRAFT, name: ' Acme ' }

describe('clients use cases', () => {
  it('cria o cliente com os dados normalizados', async () => {
    const { services, clients } = createFakeClients()
    expect(await services.clients.create(draft)).toEqual({ ok: true, value: 'client-new-1' })
    expect(clients.calls).toEqual(['create:Acme'])
  })

  it('não chega ao repositório com dados inválidos', async () => {
    const { services, clients } = createFakeClients()
    expect(await services.clients.create({ ...draft, name: '' })).toMatchObject({ ok: false })
    expect(await services.clients.update('client-1', { ...draft, email: 'x' })).toMatchObject({ ok: false })
    expect(await services.clients.addContact('client-1', EMPTY_CONTACT_DRAFT)).toMatchObject({ ok: false })
    expect(clients.calls).toEqual([])
  })

  it('devolve o erro do repositório sem esconder', async () => {
    const { services, clients } = createFakeClients()
    clients.fail = true
    expect(await services.clients.create(draft)).toMatchObject({ ok: false, error: { code: 'forbidden' } })
    expect(await services.clients.setArchived('client-1', true)).toMatchObject({ ok: false })
  })

  it('arquivar e desarquivar passam direto', async () => {
    const { services, clients } = createFakeClients()
    await services.clients.setArchived('client-1', true)
    await services.clients.setArchived('client-1', false)
    expect(clients.calls).toEqual(['setArchived:client-1:true', 'setArchived:client-1:false'])
  })

  it('contato: valida e normaliza', async () => {
    const { services, clients } = createFakeClients()
    const result = await services.clients.addContact('client-1', { ...EMPTY_CONTACT_DRAFT, name: ' Ana ' })
    expect(result).toMatchObject({ ok: true, value: { name: 'Ana', clientId: 'client-1' } })
    expect(clients.calls).toEqual(['addContact:client-1:Ana'])
  })
})
