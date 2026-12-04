import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD_DRAFT } from '../domain/board'
import { column, createFakeBoards } from '../testing/fakes'

const draft = { ...EMPTY_BOARD_DRAFT, title: 'Produto' }

describe('boards use cases', () => {
  it('cria o quadro com as colunas sugeridas para o tipo', async () => {
    const { services, boards } = createFakeBoards()
    expect(await services.boards.create({ ...draft, type: 'scrum' })).toEqual({ ok: true, value: 'board-1' })
    expect(boards.calls).toEqual(['createBoard:Produto:Backlog|A fazer|Em andamento|Revisão|Concluído'])
  })

  it('não chega ao repositório com dados inválidos', async () => {
    const { services, boards } = createFakeBoards()
    expect(await services.boards.create({ ...draft, title: ' ' })).toMatchObject({
      ok: false,
      error: { code: 'required' },
    })
    expect(await services.boards.update('board-1', { ...draft, accessLink: 'javascript:x' })).toMatchObject({
      ok: false,
    })
    expect(boards.calls).toEqual([])
  })

  it('devolve o erro do repositório sem esconder', async () => {
    const { services, boards } = createFakeBoards()
    boards.fail = true
    expect(await services.boards.create(draft)).toMatchObject({ ok: false, error: { code: 'forbidden' } })
    expect(await services.boards.archive('board-1')).toMatchObject({ ok: false })
  })

  it('nova coluna: título aparado, próxima cor livre e posição no fim', async () => {
    const { services, boards } = createFakeBoards()
    const existing = [
      column({ id: 'a', color: '#9ca3af', position: 1024 }),
      column({ id: 'b', color: '#38bdf8', position: 2048 }),
    ]
    const result = await services.boards.addColumn('board-1', '  Revisão ', existing)
    expect(result).toMatchObject({ ok: true, value: { title: 'Revisão', color: '#2563eb', position: 3072 } })
    expect(boards.calls).toEqual(['createColumn:Revisão:#2563eb:3072'])
  })

  it('renomear devolve o título normalizado; vazio é recusado', async () => {
    const { services, boards } = createFakeBoards()
    expect(await services.boards.renameColumn('col-1', '  Triagem ')).toEqual({ ok: true, value: 'Triagem' })
    expect(boards.calls).toEqual(['updateColumn:col-1:{"title":"Triagem"}'])
    expect(await services.boards.renameColumn('col-1', '  ')).toMatchObject({ ok: false })
    boards.fail = true
    expect(await services.boards.renameColumn('col-1', 'Outra')).toMatchObject({ ok: false })
  })

  it('rótulo exige nome e cor válida', async () => {
    const { services } = createFakeBoards()
    expect(await services.boards.addLabel('board-1', ' Bug ', '#ef4444')).toMatchObject({
      ok: true,
      value: { name: 'Bug', color: '#ef4444' },
    })
    expect(await services.boards.addLabel('board-1', '', '#ef4444')).toMatchObject({ ok: false })
    expect(await services.boards.addLabel('board-1', 'Bug', 'vermelho')).toMatchObject({ ok: false })
  })
})
