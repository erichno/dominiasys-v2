import { describe, expect, it } from 'vitest'
import { card, createFakeBoards } from '../testing/fakes'

const todo = [card({ id: 'a', position: 1024 }), card({ id: 'b', position: 2048 })]
const command = { boardId: 'board-1', columnId: 'col-1', title: '  Novo card  ' }

describe('card use cases', () => {
  it('cria o card no fim da coluna, com o título aparado', async () => {
    const { services, cards } = createFakeBoards()
    const result = await services.cards.create(command, todo)
    expect(result).toMatchObject({ ok: true, value: { title: 'Novo card', columnId: 'col-1' } })
    expect(cards.calls).toEqual(['createCard:Novo card:col-1:3072:tarefa:null'])
  })

  it('a posição considera só a coluna de destino', async () => {
    const { services, cards } = createFakeBoards()
    await services.cards.create({ ...command, columnId: 'col-2' }, todo)
    expect(cards.calls).toEqual(['createCard:Novo card:col-2:1024:tarefa:null'])
  })

  it('card filho só de história', async () => {
    const { services, cards } = createFakeBoards()
    const story = card({ id: 'story', type: 'historia' })
    expect((await services.cards.create({ ...command, parentId: 'story' }, [story])).ok).toBe(true)
    expect(await services.cards.create({ ...command, parentId: 'a' }, todo)).toMatchObject({
      ok: false,
      error: { code: 'parent-invalid' },
    })
    expect(cards.calls).toHaveLength(1)
  })

  it('recusa título vazio sem chamar o repositório', async () => {
    const { services, cards } = createFakeBoards()
    expect(await services.cards.create({ ...command, title: ' ' }, todo)).toMatchObject({ ok: false })
    expect(cards.calls).toEqual([])
  })

  it('alterar: grava e devolve o que foi normalizado; sem mudança não chama o repositório', async () => {
    const { services, cards } = createFakeBoards()
    expect(await services.cards.change(todo[0]!, { title: ' Ajustado ' }, todo)).toEqual({
      ok: true,
      value: { title: 'Ajustado' },
    })
    expect(await services.cards.change(todo[0]!, {}, todo)).toEqual({ ok: true, value: {} })
    expect(cards.calls).toEqual(['updateCard:a:{"title":"Ajustado"}'])
  })

  it('alterar: falha do repositório volta como erro', async () => {
    const { services, cards } = createFakeBoards()
    cards.fail = true
    expect(await services.cards.change(todo[0]!, { priority: 'high' }, todo)).toMatchObject({
      ok: false,
      error: { code: 'forbidden' },
    })
  })

  it('mover grava coluna e posição', async () => {
    const { services, cards } = createFakeBoards()
    await services.cards.move({ cardId: 'a', columnId: 'col-2', position: 512 })
    expect(cards.calls).toEqual(['updateCard:a:{"columnId":"col-2","position":512}'])
  })

  it('responsáveis: só envia a diferença (tira antes de incluir)', async () => {
    const { services, cards } = createFakeBoards()
    await services.cards.setAssignees('a', ['p1', 'p3'], ['p1', 'p2'])
    expect(cards.calls).toEqual(['removeAssignees:a:p2', 'addAssignees:a:p3'])
    cards.calls.length = 0
    await services.cards.setAssignees('a', ['p1'], ['p1'])
    expect(cards.calls).toEqual([])
  })

  it('responsáveis: se tirar falhar, não inclui', async () => {
    const { services, cards } = createFakeBoards()
    cards.fail = true
    expect(await services.cards.setAssignees('a', ['p3'], ['p2'])).toMatchObject({ ok: false })
    expect(cards.calls).toEqual(['removeAssignees:a:p2'])
  })

  it('checklist: valida o texto e põe o item no fim', async () => {
    const { services, cards } = createFakeBoards()
    const items = [{ id: 'i', cardId: 'a', title: 'x', done: false, position: 1024 }]
    expect(await services.cards.addChecklistItem('a', ' Revisar ', items)).toMatchObject({
      ok: true,
      value: { title: 'Revisar', position: 2048 },
    })
    expect(await services.cards.addChecklistItem('a', '  ', items)).toMatchObject({ ok: false })
    expect(cards.calls).toEqual(['addChecklistItem:Revisar:2048'])
  })

  it('comentário: valida e aprara', async () => {
    const { services, cards } = createFakeBoards()
    expect(await services.cards.addComment('a', '  ok  ')).toMatchObject({
      ok: true,
      value: { content: 'ok' },
    })
    expect(await services.cards.addComment('a', '')).toMatchObject({ ok: false })
    expect(cards.calls).toEqual(['addComment:ok'])
  })
})
