import { describe, expect, it } from 'vitest'
import { planMove } from './drag'
import { card } from '../testing/fakes'

const cards = [
  card({ id: 'a', columnId: 'todo', position: 1024 }),
  card({ id: 'b', columnId: 'todo', position: 2048 }),
  card({ id: 'c', columnId: 'todo', position: 3072 }),
  card({ id: 'x', columnId: 'done', position: 1024 }),
]

describe('planMove', () => {
  it('soltar sobre uma coluna manda o card para o fim dela', () => {
    expect(planMove(cards, 'a', { kind: 'column', columnId: 'done' })).toEqual({
      cardId: 'a',
      columnId: 'done',
      position: 2048,
    })
  })

  it('soltar sobre uma coluna vazia usa a posição inicial', () => {
    expect(planMove(cards, 'a', { kind: 'column', columnId: 'empty' })).toEqual({
      cardId: 'a',
      columnId: 'empty',
      position: 1024,
    })
  })

  it('subindo na mesma coluna, entra ANTES do alvo', () => {
    expect(planMove(cards, 'c', { kind: 'card', cardId: 'b' })).toEqual({
      cardId: 'c',
      columnId: 'todo',
      position: 1536,
    })
  })

  it('descendo na mesma coluna, entra DEPOIS do alvo', () => {
    expect(planMove(cards, 'a', { kind: 'card', cardId: 'b' })).toEqual({
      cardId: 'a',
      columnId: 'todo',
      position: 2560,
    })
  })

  it('descendo até o último, vai para o fim', () => {
    expect(planMove(cards, 'a', { kind: 'card', cardId: 'c' })).toEqual({
      cardId: 'a',
      columnId: 'todo',
      position: 4096,
    })
  })

  it('soltar sobre o primeiro card de outra coluna entra antes dele', () => {
    expect(planMove(cards, 'b', { kind: 'card', cardId: 'x' })).toEqual({
      cardId: 'b',
      columnId: 'done',
      position: 512,
    })
  })

  it('não faz nada ao soltar sobre si mesmo ou quando fica onde já estava', () => {
    expect(planMove(cards, 'a', { kind: 'card', cardId: 'a' })).toBeNull()
    expect(planMove(cards, 'c', { kind: 'column', columnId: 'todo' })).toBeNull()
  })

  it('ignora card ou alvo inexistente', () => {
    expect(planMove(cards, 'zzz', { kind: 'column', columnId: 'done' })).toBeNull()
    expect(planMove(cards, 'a', { kind: 'card', cardId: 'zzz' })).toBeNull()
  })
})
