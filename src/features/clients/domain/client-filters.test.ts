import { describe, expect, it } from 'vitest'
import { filterClients, NO_CLIENT_FILTER } from './client-filters'
import { client } from '../testing/fakes'

const clients = [
  client({ id: '1', name: 'Itaú Tech', document: '11222333000181', stage: 'ativo', city: 'São Paulo' }),
  client({ id: '2', name: 'Beta Ltda', stage: 'lead', segment: 'Varejo' }),
  client({ id: '3', name: 'Antiga SA', stage: 'inativo', archived: true }),
]

describe('filterClients', () => {
  it('sem filtro, esconde os arquivados', () => {
    expect(filterClients(clients, NO_CLIENT_FILTER).map((c) => c.id)).toEqual(['1', '2'])
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, showArchived: true })).toHaveLength(3)
  })

  it('busca sem acento e sem diferenciar maiúsculas, em nome, cidade e segmento', () => {
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, query: 'itau' }).map((c) => c.id)).toEqual(['1'])
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, query: 'sao paulo' }).map((c) => c.id)).toEqual([
      '1',
    ])
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, query: 'varejo' }).map((c) => c.id)).toEqual(['2'])
  })

  it('busca por documento com ou sem máscara', () => {
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, query: '11.222.333' }).map((c) => c.id)).toEqual([
      '1',
    ])
  })

  it('filtra por situação', () => {
    expect(filterClients(clients, { ...NO_CLIENT_FILTER, stage: 'lead' }).map((c) => c.id)).toEqual(['2'])
  })
})
