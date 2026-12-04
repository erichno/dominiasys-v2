import { describe, expect, it } from 'vitest'
import { describeActivity } from './activity'
import { checklistProgress } from './checklist'
import { canHaveChildren, formatIsoDate, isOverdue, parentCandidates, toIsoDate } from './card'
import { initials } from './person'
import { positionAtEnd, positionBetween } from './position'
import { card } from '../testing/fakes'

describe('datas', () => {
  it('toIsoDate usa o dia local, sem passar por UTC', () => {
    expect(toIsoDate(new Date(2026, 11, 1, 23, 30))).toBe('2026-12-01')
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })
  it('formata AAAA-MM-DD', () => {
    expect(formatIsoDate('2026-12-01')).toBe('01/12/2026')
    expect(formatIsoDate('2026-12-01', true)).toBe('01/12')
  })
  it('atrasado = prazo vencido e não concluído', () => {
    expect(isOverdue({ dueDate: '2026-12-01', completedAt: null }, '2026-12-02')).toBe(true)
    expect(isOverdue({ dueDate: '2026-12-02', completedAt: null }, '2026-12-02')).toBe(false)
    expect(isOverdue({ dueDate: '2026-12-01', completedAt: '2026-12-01T10:00:00Z' }, '2026-12-02')).toBe(
      false,
    )
    expect(isOverdue({ dueDate: null, completedAt: null }, '2026-12-02')).toBe(false)
  })
})

describe('hierarquia', () => {
  it('só história de 1º nível tem filhos', () => {
    expect(canHaveChildren(card({ type: 'historia' }))).toBe(true)
    expect(canHaveChildren(card({ type: 'historia', parentId: 'x' }))).toBe(false)
    expect(canHaveChildren(card({ type: 'bug' }))).toBe(false)
  })
  it('candidatos a pai: histórias, exceto o próprio card; história não tem pai', () => {
    const story = card({ id: 's', type: 'historia' })
    const task = card({ id: 't' })
    expect(parentCandidates(task, [story, task]).map((c) => c.id)).toEqual(['s'])
    expect(parentCandidates(story, [story, task])).toEqual([])
  })
})

describe('posição', () => {
  it('fim da lista e entre vizinhos', () => {
    expect(positionAtEnd([])).toBe(1024)
    expect(positionAtEnd([{ position: 1024 }, { position: 3072 }])).toBe(4096)
    expect(positionBetween(null, null)).toBe(1024)
    expect(positionBetween(null, 1024)).toBe(512)
    expect(positionBetween(1024, null)).toBe(2048)
    expect(positionBetween(1024, 2048)).toBe(1536)
  })
})

describe('apoio', () => {
  it('iniciais', () => {
    expect(initials('Maria Souza Lima')).toBe('MS')
    expect(initials('  ana ')).toBe('A')
    expect(initials(null)).toBe('?')
  })
  it('progresso do checklist', () => {
    expect(checklistProgress([])).toEqual({ done: 0, total: 0, percent: 0 })
    const item = (done: boolean) => ({ id: String(done), cardId: 'c', title: 't', done, position: 1 })
    expect(checklistProgress([item(true), item(false), item(true)])).toEqual({
      done: 2,
      total: 3,
      percent: 67,
    })
  })
  it('descreve o histórico', () => {
    const base = { id: '1', cardId: 'c', actorId: null, oldValue: null, newValue: null, createdAt: '' }
    expect(describeActivity({ ...base, action: 'created' })).toBe('criou o card')
    expect(describeActivity({ ...base, action: 'moved', oldValue: 'A fazer', newValue: 'Concluído' })).toBe(
      'moveu o card de “A fazer” para “Concluído”',
    )
    expect(
      describeActivity({ ...base, action: 'priority_changed', oldValue: 'low', newValue: 'urgent' }),
    ).toBe('mudou a prioridade de Baixa para Urgente')
    expect(describeActivity({ ...base, action: 'due_date_changed', newValue: '2026-12-05' })).toBe(
      'definiu o prazo para 05/12/2026',
    )
    expect(describeActivity({ ...base, action: 'due_date_changed', oldValue: '2026-12-05' })).toBe(
      'removeu o prazo',
    )
    expect(describeActivity({ ...base, action: 'assignee_added', newValue: 'Eva' })).toBe(
      'atribuiu o card a Eva',
    )
    expect(describeActivity({ ...base, action: 'qualquer' })).toBe('qualquer')
  })
})
