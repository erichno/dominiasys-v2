import { describe, expect, it } from 'vitest'
import type { ImportContext, ImportDraft } from '../domain/import-cards'
import { column, createFakeBoards, person } from '../testing/fakes'

const CONTEXT: ImportContext = {
  columns: [
    column({ id: 'todo', title: 'A fazer' }),
    column({ id: 'done', title: 'Concluído', isDone: true }),
  ],
  people: [person('u-mari', 'Mariana Lima')],
  openCards: [{ number: 7, title: 'Corrigir login' }],
  today: '2026-12-05',
}
const TEXT = 'Mariana: revisar proposta até 20/12\nEnviar contrato'

describe('splitWithAi', () => {
  it('manda o texto limpo e o contexto à IA e confere a proposta contra o quadro', async () => {
    const { services, importer } = createFakeBoards()
    importer.items = [
      {
        title: 'Revisar proposta',
        assignees: ['Mariana'],
        dueDate: '2026-12-20',
        columnId: 'inventada',
        priority: 'high',
      },
      { title: '' },
    ]
    const result = await services.cardImport.splitWithAi(`  ${TEXT}  `, CONTEXT)
    expect(importer.calls).toEqual([{ text: TEXT, context: CONTEXT }])
    expect(result.ok && result.value).toHaveLength(1)
    expect(result.ok && result.value[0]).toMatchObject({
      title: 'Revisar proposta',
      assigneeIds: ['u-mari'],
      dueDate: '2026-12-20',
      columnId: 'todo',
      priority: 'high',
    })
  })

  it('não chama a IA com texto vazio ou grande demais', async () => {
    const { services, importer } = createFakeBoards()
    const empty = await services.cardImport.splitWithAi('  ', CONTEXT)
    expect(!empty.ok && empty.error.code).toBe('import-empty')
    const big = await services.cardImport.splitWithAi('a'.repeat(15_001), CONTEXT)
    expect(!big.ok && big.error.code).toBe('import-too-long')
    expect(importer.calls).toEqual([])
  })

  it('avisa quando a IA não achou nada e repassa o erro dela', async () => {
    const { services, importer } = createFakeBoards()
    const none = await services.cardImport.splitWithAi(TEXT, CONTEXT)
    expect(!none.ok && none.error.code).toBe('import-nothing')
    importer.fail = true
    const failed = await services.cardImport.splitWithAi(TEXT, CONTEXT)
    expect(!failed.ok && failed.error.code).toBe('http-422')
  })
})

describe('splitLocal', () => {
  it('separa por linha, sem chamar a IA', () => {
    const { services, importer } = createFakeBoards()
    const result = services.cardImport.splitLocal(TEXT, CONTEXT)
    expect(result.ok && result.value.map((d) => d.title)).toEqual([
      'Revisar proposta até 20/12',
      'Enviar contrato',
    ])
    expect(importer.calls).toEqual([])
  })

  it('avisa quando não há nenhuma pendência', () => {
    const { services } = createFakeBoards()
    const result = services.cardImport.splitLocal('- -\n- -', CONTEXT)
    expect(!result.ok && result.error.code).toBe('import-nothing')
  })
})

describe('create', () => {
  const draft = (patch: Partial<ImportDraft> = {}): ImportDraft => ({
    title: 'Revisar',
    description: '',
    assigneeIds: ['u-mari'],
    assigneeHints: [],
    assigneeNotes: [],
    priority: 'medium',
    dueDate: null,
    columnId: 'todo',
    duplicateOf: null,
    source: '',
    ...patch,
  })

  it('cria os cards revisados de uma vez e devolve quantos foram', async () => {
    const { services, cards } = createFakeBoards()
    const result = await services.cardImport.create('board-1', [draft(), draft({ title: 'Enviar' })])
    expect(result).toEqual({ ok: true, value: 2 })
    expect(cards.imported[0]?.boardId).toBe('board-1')
    expect(cards.imported[0]?.cards.map((c) => c.title)).toEqual(['Revisar', 'Enviar'])
  })

  it('não cria nada com título em branco ou lista vazia', async () => {
    const { services, cards } = createFakeBoards()
    const blank = await services.cardImport.create('board-1', [draft({ title: ' ' })])
    expect(!blank.ok && blank.error.code).toBe('import-title-required')
    const none = await services.cardImport.create('board-1', [])
    expect(!none.ok && none.error.code).toBe('import-none')
    expect(cards.imported).toEqual([])
  })

  it('repassa a recusa do banco', async () => {
    const { services, cards } = createFakeBoards()
    cards.fail = true
    const result = await services.cardImport.create('board-1', [draft()])
    expect(result.ok).toBe(false)
  })
})
