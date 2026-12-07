import { describe, expect, it } from 'vitest'
import {
  cardsOfColumn,
  childCounts,
  withCardAdded,
  withCardAssignees,
  withCardAttachments,
  withCardChanged,
  withCardRemoved,
  withColumnAdded,
  withCardMoved,
  withColumnRemoved,
} from './board-data'
import { board, boardData, card, column } from '../testing/fakes'

describe('BoardData', () => {
  const base = boardData({
    cards: [
      card({ id: 'story', type: 'historia', position: 1024 }),
      card({ id: 'child', parentId: 'story', position: 2048 }),
      card({ id: 'other', columnId: 'col-2', position: 1024 }),
    ],
    cardLabels: { child: ['l1'] },
    cardAssignees: { child: ['p1'] },
    cardAttachments: { child: 2 },
  })

  it('lista os cards de uma coluna por posição', () => {
    const data = withCardAdded(base, card({ id: 'first', position: 10 }))
    expect(cardsOfColumn(data.cards, 'col-1').map((c) => c.id)).toEqual(['first', 'story', 'child'])
  })

  it('conta os filhos de cada história', () => {
    expect(childCounts(base.cards)).toEqual({ story: 1 })
  })

  it('altera um card sem mexer nos outros', () => {
    const data = withCardChanged(base, 'child', { title: 'Novo' })
    expect(data.cards.find((c) => c.id === 'child')?.title).toBe('Novo')
    expect(data.cards.find((c) => c.id === 'story')?.title).toBe('Escrever testes')
    expect(base.cards.find((c) => c.id === 'child')?.title).toBe('Escrever testes') // imutável
  })

  it('remover uma história solta os filhos e limpa rótulos e responsáveis do card removido', () => {
    const data = withCardRemoved(base, 'story')
    expect(data.cards.map((c) => c.id)).toEqual(['child', 'other'])
    expect(data.cards.find((c) => c.id === 'child')?.parentId).toBeNull()
    const child = withCardRemoved(base, 'child')
    expect(child.cardLabels).toEqual({})
    expect(child.cardAssignees).toEqual({})
    expect(child.cardAttachments).toEqual({})
  })

  it('remover uma coluna leva os cards dela', () => {
    const data = withColumnRemoved(base, 'col-1')
    expect(data.columns.map((c) => c.id)).toEqual(['col-2'])
    expect(data.cards.map((c) => c.id)).toEqual(['other'])
  })

  it('mantém as colunas ordenadas ao incluir uma nova', () => {
    const data = withColumnAdded(base, column({ id: 'mid', position: 1500 }))
    expect(data.columns.map((c) => c.id)).toEqual(['col-1', 'mid', 'col-2'])
  })

  it('anexos: atualiza a contagem do card e zero tira a entrada', () => {
    expect(withCardAttachments(base, 'story', 3).cardAttachments).toEqual({ child: 2, story: 3 })
    expect(withCardAttachments(base, 'child', 1).cardAttachments).toEqual({ child: 1 })
    expect(withCardAttachments(base, 'child', 0).cardAttachments).toEqual({})
    expect(withCardAttachments(base, 'story', 0)).toBe(base) // nada a mudar: mesma referência
  })

  it('troca os responsáveis de um card', () => {
    expect(withCardAssignees(base, 'story', ['p2']).cardAssignees).toEqual({ child: ['p1'], story: ['p2'] })
    expect(board().id).toBe(base.board.id)
  })
})

describe('withCardMoved', () => {
  const data = boardData({
    cards: [card({ id: 'a' }), card({ id: 'b', columnId: 'col-2', completedAt: '2026-12-01T10:00:00Z' })],
  })

  it('entrar numa coluna "concluído" marca a conclusão; sair limpa', () => {
    const done = withCardMoved(data, { cardId: 'a', columnId: 'col-2', position: 10 }, '2026-12-04T09:00:00Z')
    expect(done.cards[0]).toMatchObject({
      columnId: 'col-2',
      position: 10,
      completedAt: '2026-12-04T09:00:00Z',
    })
    const back = withCardMoved(data, { cardId: 'b', columnId: 'col-1', position: 10 }, 'x')
    expect(back.cards[1]).toMatchObject({ columnId: 'col-1', completedAt: null })
  })

  it('reordenar dentro da mesma coluna não mexe na conclusão', () => {
    const same = withCardMoved(data, { cardId: 'b', columnId: 'col-2', position: 5 }, 'novo')
    expect(same.cards[1]).toMatchObject({ position: 5, completedAt: '2026-12-01T10:00:00Z' })
  })
})
