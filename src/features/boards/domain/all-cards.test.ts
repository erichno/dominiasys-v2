import { describe, expect, it } from 'vitest'
import {
  cardsOfMerged,
  filterAllCards,
  labelOptions,
  mergeColumns,
  nameKey,
  NO_ALL_FILTER,
  progressByBoard,
  type AllBoardsData,
} from './all-cards'
import { board, card, column } from '../testing/fakes'

const A = board({ id: 'a', title: 'Produto' })
const B = board({ id: 'b', title: 'Marketing' })

const columns = [
  column({ id: 'a1', boardId: 'a', title: 'A fazer', position: 1 }),
  column({ id: 'a2', boardId: 'a', title: 'Em andamento', position: 2 }),
  column({ id: 'a3', boardId: 'a', title: 'Concluído', position: 3, isDone: true }),
  column({ id: 'b0', boardId: 'b', title: 'Backlog', position: 1 }),
  column({ id: 'b1', boardId: 'b', title: 'a fazer ', position: 2 }),
  column({ id: 'b2', boardId: 'b', title: 'CONCLUIDO', position: 3, isDone: true }),
]

const data: AllBoardsData = {
  cardAttachments: {},
  boards: [A, B],
  columns,
  labels: [
    { id: 'la', boardId: 'a', name: 'Urgente', color: '#f00' },
    { id: 'lb', boardId: 'b', name: ' urgente', color: '#f00' },
    { id: 'lc', boardId: 'b', name: 'Site', color: '#00f' },
  ],
  cards: [
    card({ id: '1', boardId: 'a', columnId: 'a1', number: 1, title: 'Corrigir login', position: 2 }),
    card({
      id: '2',
      boardId: 'a',
      columnId: 'a1',
      number: 2,
      title: 'Nova home',
      position: 1,
      type: 'historia',
    }),
    card({ id: '3', boardId: 'b', columnId: 'b1', number: 1, title: 'Post de lançamento', position: 1 }),
    card({
      id: '4',
      boardId: 'b',
      columnId: 'b2',
      number: 2,
      title: 'Banner',
      completedAt: '2026-12-01T00:00:00Z',
    }),
    card({
      id: '5',
      boardId: 'a',
      columnId: 'a2',
      number: 3,
      title: 'Subtarefa',
      parentId: '2',
      dueDate: '2026-11-30',
    }),
  ],
  cardLabels: { '1': ['la'], '3': ['lb'], '4': ['lc'] },
  cardAssignees: { '1': ['ana'], '3': ['ana', 'bia'] },
}

describe('nameKey', () => {
  it('ignora acento, caixa e espaços nas pontas', () => {
    expect(nameKey('  Concluído ')).toBe(nameKey('CONCLUIDO'))
  })
})

describe('mergeColumns', () => {
  const merged = mergeColumns(columns)

  it('junta colunas de mesmo nome entre os quadros, mesmo com acento ou caixa diferentes', () => {
    expect(merged.find((m) => m.key === 'a fazer')?.columnIds).toEqual(['a1', 'b1'])
    expect(merged.find((m) => m.key === 'concluido')).toMatchObject({ columnIds: ['a3', 'b2'], done: true })
  })

  it('ordena pela posição relativa: Backlog à esquerda, Concluído à direita', () => {
    expect(merged.map((m) => m.title)).toEqual(['Backlog', 'A fazer', 'Em andamento', 'Concluído'])
  })

  it('mostra o nome mais usado entre os quadros', () => {
    const titles = mergeColumns([
      column({ id: '1', boardId: 'a', title: 'Revisão' }),
      column({ id: '2', boardId: 'b', title: 'revisão' }),
      column({ id: '3', boardId: 'c', title: 'revisão' }),
    ])
    expect(titles).toHaveLength(1)
    expect(titles[0]?.title).toBe('revisão')
  })
})

describe('filterAllCards', () => {
  const ids = (filter: Partial<typeof NO_ALL_FILTER>) =>
    filterAllCards(data, { ...NO_ALL_FILTER, ...filter }).map((c) => c.id)

  it('sem filtro devolve tudo', () => expect(ids({})).toEqual(['1', '2', '3', '4', '5']))
  it('por quadro', () => expect(ids({ boardIds: ['b'] })).toEqual(['3', '4']))
  it('por responsável', () => expect(ids({ assigneeId: 'ana' })).toEqual(['1', '3']))
  it('por tipo', () => expect(ids({ type: 'historia' })).toEqual(['2']))
  it('por rótulo, juntando o mesmo nome de quadros diferentes', () => {
    expect(ids({ labelKey: 'urgente' })).toEqual(['1', '3'])
  })
  it('busca por título ou número', () => {
    expect(ids({ search: 'login' })).toEqual(['1'])
    expect(ids({ search: '#3' })).toEqual(['5'])
  })
  it('esconde subtarefas', () => expect(ids({ hideSubtasks: true })).not.toContain('5'))
})

describe('labelOptions e cardsOfMerged', () => {
  it('um rótulo por nome, limitado aos quadros marcados', () => {
    expect(labelOptions(data, []).map((l) => l.name)).toEqual(['Site', 'Urgente'])
    expect(labelOptions(data, ['a']).map((l) => l.name)).toEqual(['Urgente'])
  })

  it('cards de uma coluna reunida: por quadro e depois por posição', () => {
    const todo = mergeColumns(columns).find((m) => m.key === 'a fazer')!
    expect(cardsOfMerged(data.cards, todo, data.boards).map((c) => c.id)).toEqual(['2', '1', '3'])
  })
})

describe('progressByBoard', () => {
  it('conta total, concluídos e atrasados em aberto', () => {
    const progress = progressByBoard(data, '2026-12-05')
    expect(progress.find((p) => p.board.id === 'a')).toMatchObject({ total: 3, done: 0, overdue: 1 })
    expect(progress.find((p) => p.board.id === 'b')).toMatchObject({ total: 2, done: 1, overdue: 0 })
  })
})
