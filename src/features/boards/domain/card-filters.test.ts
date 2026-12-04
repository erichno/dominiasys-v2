import { describe, expect, it } from 'vitest'
import { filterCards, isFiltering, NO_FILTER } from './card-filters'
import { card } from '../testing/fakes'

const data = {
  cards: [
    card({ id: '1', number: 1, title: 'Corrigir login', type: 'bug' }),
    card({ id: '2', number: 12, title: 'Nova home', type: 'historia' }),
    card({ id: '3', number: 13, title: 'Subtarefa da home', parentId: '2' }),
  ],
  cardAssignees: { '1': ['ana'], '3': ['ana', 'bia'] },
  cardLabels: { '2': ['urgente'] },
}
const ids = (filter: Partial<typeof NO_FILTER>) =>
  filterCards(data, { ...NO_FILTER, ...filter }).map((c) => c.id)

describe('filterCards', () => {
  it('sem filtro devolve tudo', () => expect(ids({})).toEqual(['1', '2', '3']))
  it('busca no título sem diferenciar maiúsculas', () => expect(ids({ search: 'HOME' })).toEqual(['2', '3']))
  it('busca pelo número, com ou sem #', () => {
    expect(ids({ search: '#12' })).toEqual(['2'])
    expect(ids({ search: '13' })).toEqual(['3'])
  })
  it('filtra por responsável (o card aparece para cada um deles)', () => {
    expect(ids({ assigneeId: 'ana' })).toEqual(['1', '3'])
    expect(ids({ assigneeId: 'bia' })).toEqual(['3'])
  })
  it('filtra por tipo e por rótulo', () => {
    expect(ids({ type: 'bug' })).toEqual(['1'])
    expect(ids({ labelId: 'urgente' })).toEqual(['2'])
  })
  it('esconde subtarefas', () => expect(ids({ hideSubtasks: true })).toEqual(['1', '2']))
  it('combina filtros', () => expect(ids({ assigneeId: 'ana', search: 'login' })).toEqual(['1']))
  it('diz quando há filtro ativo (esconder subtarefas é preferência, não filtro)', () => {
    expect(isFiltering(NO_FILTER)).toBe(false)
    expect(isFiltering({ ...NO_FILTER, hideSubtasks: true })).toBe(false)
    expect(isFiltering({ ...NO_FILTER, search: 'x' })).toBe(true)
  })
})
