import { describe, expect, it } from 'vitest'
import { checkParent, diffIds, validateCardChanges } from './card-rules'
import { card } from '../testing/fakes'

const story = card({ id: 'story', type: 'historia' })
const child = card({ id: 'child', parentId: 'story' })
const task = card({ id: 'task' })
const cards = [story, child, task]

describe('validateCardChanges', () => {
  it('apara título e descrição', () => {
    const result = validateCardChanges(task, { title: '  Novo título  ', description: ' texto ' }, cards)
    expect(result).toEqual({ ok: true, value: { title: 'Novo título', description: 'texto' } })
  })

  it('recusa título vazio ou longo demais', () => {
    expect(validateCardChanges(task, { title: '   ' }, cards)).toMatchObject({
      ok: false,
      error: { code: 'required' },
    })
    expect(validateCardChanges(task, { title: 'x'.repeat(201) }, cards)).toMatchObject({
      ok: false,
      error: { code: 'too-long' },
    })
  })

  it('aceita vincular a uma história do mesmo quadro', () => {
    expect(validateCardChanges(task, { parentId: 'story' }, cards).ok).toBe(true)
  })

  it('recusa pai que não é história, que não existe ou que é de outro quadro', () => {
    expect(validateCardChanges(task, { parentId: 'child' }, cards)).toMatchObject({
      error: { code: 'parent-invalid' },
    })
    expect(validateCardChanges(task, { parentId: 'nada' }, cards)).toMatchObject({
      error: { code: 'parent-missing' },
    })
    const other = card({ id: 'other', type: 'historia', boardId: 'board-2' })
    expect(validateCardChanges(task, { parentId: 'other' }, [...cards, other])).toMatchObject({
      error: { code: 'parent-missing' },
    })
  })

  it('recusa pai de si mesmo', () => {
    expect(validateCardChanges(task, { parentId: 'task' }, cards)).toMatchObject({
      error: { code: 'parent-self' },
    })
  })

  it('uma história não pode ser filha de outra', () => {
    const nested = card({ id: 'nested', type: 'historia' })
    expect(validateCardChanges(nested, { parentId: 'story' }, [...cards, nested])).toMatchObject({
      error: { code: 'parent-nested' },
    })
    expect(validateCardChanges(child, { type: 'historia' }, cards)).toMatchObject({
      error: { code: 'parent-nested' },
    })
  })

  it('história com filhos não muda de tipo', () => {
    expect(validateCardChanges(story, { type: 'bug' }, cards)).toMatchObject({
      error: { code: 'story-has-children' },
    })
    expect(validateCardChanges(card({ id: 'lonely', type: 'historia' }), { type: 'bug' }, cards).ok).toBe(
      true,
    )
  })

  it('desvincular (parentId null) sempre é permitido', () => {
    expect(validateCardChanges(child, { parentId: null }, cards)).toEqual({
      ok: true,
      value: { parentId: null },
    })
  })
})

describe('checkParent', () => {
  it('sem pai está sempre certo', () => {
    expect(checkParent(task, null, cards).ok).toBe(true)
  })
})

describe('diffIds', () => {
  it('separa quem entrou de quem saiu', () => {
    expect(diffIds(['a', 'c'], ['a', 'b'])).toEqual({ added: ['c'], removed: ['b'] })
    expect(diffIds([], [])).toEqual({ added: [], removed: [] })
  })
})
