import { describe, expect, it } from 'vitest'
import {
  checkImportText,
  defaultColumnId,
  MAX_IMPORT_TEXT,
  parseDueDate,
  parseListLocal,
  resolveAiItems,
  toNewCards,
  validIsoDate,
  type ImportContext,
  type ImportDraft,
} from './import-cards'
import type { BoardColumn } from './column'
import type { Person } from './person'

const col = (id: string, title: string, isDone = false): BoardColumn => ({
  id,
  boardId: 'b',
  title,
  color: '#fff',
  position: 1,
  isDone,
})
const person = (id: string, fullName: string): Person => ({ id, fullName, role: 'staff' })
const CONTEXT: ImportContext = {
  columns: [col('done', 'Concluído', true), col('todo', 'A fazer'), col('doing', 'Em andamento')],
  people: [
    person('u-mari', 'Mariana Lima'),
    person('u-erich', 'Erich Noronha'),
    person('u-m1', 'Milena Cavichi'),
    person('u-m2', 'Milena Souza'),
  ],
  openCards: [{ number: 7, title: 'Corrigir login' }],
  today: '2026-12-05',
}

describe('checkImportText', () => {
  it('limpa e aceita; recusa vazio e grande demais', () => {
    expect(checkImportText('  a\r\nb  ')).toEqual({ ok: true, value: 'a\nb' })
    const empty = checkImportText('  ')
    expect(!empty.ok && empty.error.code).toBe('import-empty')
    const big = checkImportText('a'.repeat(MAX_IMPORT_TEXT + 1))
    expect(!big.ok && big.error.code).toBe('import-too-long')
  })
})

describe('defaultColumnId / validIsoDate', () => {
  it('a coluna padrão é a primeira que não é de concluídos', () => {
    expect(defaultColumnId(CONTEXT.columns)).toBe('todo')
    expect(defaultColumnId([col('d', 'Feito', true)])).toBe('d')
    expect(defaultColumnId([])).toBe('')
  })

  it('só aceita data real', () => {
    expect(validIsoDate('2026-12-31')).toBe('2026-12-31')
    expect(validIsoDate('2026-02-31')).toBeNull()
    expect(validIsoDate('31/12/2026')).toBeNull()
    expect(validIsoDate(null)).toBeNull()
  })
})

describe('resolveAiItems', () => {
  const resolve = (items: unknown) => resolveAiItems(items, CONTEXT)

  it('mantém o que é válido e descarta título vazio e lixo', () => {
    const drafts = resolve([
      {
        title: ' Ligar para o fornecedor ',
        description: 'Confirmar prazo',
        priority: 'high',
        dueDate: '2026-12-20',
        columnId: 'doing',
        source: 'linha 1',
      },
      { title: '   ' },
      'texto solto',
      null,
    ])
    expect(drafts).toHaveLength(1)
    expect(drafts[0]).toMatchObject({
      title: 'Ligar para o fornecedor',
      description: 'Confirmar prazo',
      priority: 'high',
      dueDate: '2026-12-20',
      columnId: 'doing',
    })
  })

  it('prioridade, coluna, prazo e duplicata inválidos caem no padrão', () => {
    const [d] = resolve([
      { title: 'X', priority: 'altíssima', columnId: 'inventada', dueDate: '2026-12-01', duplicateOf: 99 },
    ])
    expect(d).toMatchObject({ priority: 'medium', columnId: 'todo', dueDate: null, duplicateOf: null })
    expect(resolve([{ title: 'Y', duplicateOf: 7 }])[0]?.duplicateOf).toBe(7)
  })

  it('responsáveis: id do quadro vale; nome é reconhecido; ambíguo e desconhecido viram aviso; id inventado some', () => {
    const [d] = resolve([
      { title: 'X', assignees: ['u-mari', 'cavichi', 'milena', 'zeca', 'u-9f3a-inventado'] },
    ])
    expect(d?.assigneeIds).toEqual(['u-mari', 'u-m1'])
    expect(d?.assigneeNotes).toEqual(['“cavichi” → Milena Cavichi'])
    expect(d?.assigneeHints).toEqual(['milena (pode ser Milena Cavichi ou Milena Souza)', 'zeca'])
  })

  it('lista que não é lista dá vazio; limita a 100', () => {
    expect(resolve({ items: [] })).toEqual([])
    expect(resolve(Array.from({ length: 150 }, (_, i) => ({ title: `T${i}` })))).toHaveLength(100)
  })
})

describe('parseDueDate', () => {
  it('lê dia/mês com palavra de data, e dia/mês/ano; passado sem ano vale no ano seguinte', () => {
    expect(parseDueDate('entregar até 25/12', '2026-12-05')?.due).toBe('2026-12-25')
    expect(parseDueDate('entregar até 2/1', '2026-12-05')?.due).toBe('2027-01-02')
    expect(parseDueDate('fechar 10/01/2027', '2026-12-05')?.due).toBe('2027-01-10')
  })

  it('não confunde fração com data nem aceita data passada com ano', () => {
    expect(parseDueDate('1/2 xícara', '2026-12-05')).toBeNull()
    expect(parseDueDate('10/01/2025', '2026-12-05')).toBeNull()
  })
})

describe('parseListLocal', () => {
  const parse = (text: string) => parseListLocal(text, CONTEXT)

  it('uma linha por pendência, sem marcadores de lista', () => {
    const drafts = parse('- Revisar proposta\n2. Enviar contrato\n[ ] Ligar ao cliente\n\n')
    expect(drafts.map((d) => d.title)).toEqual(['Revisar proposta', 'Enviar contrato', 'Ligar ao cliente'])
    expect(drafts.every((d) => d.columnId === 'todo')).toBe(true)
  })

  it('responsável por "Nome:", "@nome", "(Nome)" e "responsável: Nome"', () => {
    expect(parse('Mariana: revisar a proposta')[0]).toMatchObject({
      title: 'Revisar a proposta',
      assigneeIds: ['u-mari'],
    })
    expect(parse('Enviar contrato @erich')[0]?.assigneeIds).toEqual(['u-erich'])
    expect(parse('Enviar contrato (Mari e Erich)')[0]?.assigneeIds).toEqual(['u-mari', 'u-erich'])
    expect(parse('Fechar escopo - responsável: Erich')[0]?.assigneeIds).toEqual(['u-erich'])
    expect(parse('Enviar resp. Erich')[0]?.assigneeIds).toEqual(['u-erich'])
    // "resp" dentro de outra palavra não é indicação de responsável.
    expect(parse('Preparar resposta para o cliente final')[0]).toMatchObject({
      title: 'Preparar resposta para o cliente final',
      assigneeIds: [],
    })
  })

  it('"Nome:" sozinho numa linha vale para os itens de baixo', () => {
    const drafts = parse('Pendências:\nMariana:\n- Revisar\n- Enviar\nErich:\n- Testar')
    expect(drafts.map((d) => [d.title, d.assigneeIds])).toEqual([
      ['Revisar', ['u-mari']],
      ['Enviar', ['u-mari']],
      ['Testar', ['u-erich']],
    ])
  })

  it('nome só no meio do título não vira responsável; @nome desconhecido vira aviso', () => {
    expect(parse('Ligar para o fornecedor - urgente')[0]).toMatchObject({
      assigneeIds: [],
      priority: 'urgent',
    })
    expect(parse('Enviar @zeca')[0]).toMatchObject({ assigneeIds: [], assigneeHints: ['zeca'] })
  })

  it('urgente, prioridade e prazo; título longo vai inteiro para a descrição', () => {
    expect(parse('Pagar fornecedor até 20/12 importante')[0]).toMatchObject({
      priority: 'high',
      dueDate: '2026-12-20',
    })
    const long =
      'Reorganizar todo o fluxo de atendimento ao cliente incluindo os scripts de resposta e os prazos internos de cada etapa'
    const [d] = parse(long)
    expect(d?.title.endsWith('…')).toBe(true)
    expect(d?.description).toBe(long)
  })

  it('marca como repetida a pendência que já existe aberta', () => {
    expect(parse('Corrigir login')[0]?.duplicateOf).toBe(7)
  })
})

describe('toNewCards', () => {
  const draft = (patch: Partial<ImportDraft> = {}): ImportDraft => ({
    title: ' Revisar ',
    description: ' x ',
    assigneeIds: ['u-mari'],
    assigneeHints: [],
    assigneeNotes: [],
    priority: 'high',
    dueDate: '2026-12-20',
    columnId: 'todo',
    duplicateOf: null,
    source: '',
    ...patch,
  })

  it('normaliza título e descrição', () => {
    expect(toNewCards([draft()])).toEqual({
      ok: true,
      value: [
        {
          columnId: 'todo',
          title: 'Revisar',
          description: 'x',
          priority: 'high',
          dueDate: '2026-12-20',
          assigneeIds: ['u-mari'],
        },
      ],
    })
  })

  it('recusa lista vazia, item sem título e excesso', () => {
    const none = toNewCards([])
    expect(!none.ok && none.error.code).toBe('import-none')
    const blank = toNewCards([draft({ title: '  ' })])
    expect(!blank.ok && blank.error.code).toBe('import-title-required')
    const many = toNewCards(Array.from({ length: 101 }, () => draft()))
    expect(!many.ok && many.error.code).toBe('import-too-many')
  })
})
