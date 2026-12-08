import { describe, expect, it } from 'vitest'
import { hintText, matchPerson, splitNames } from './person-match'
import type { Person } from './person'

const p = (id: string, fullName: string | null): Person => ({ id, fullName, role: 'staff' })
const PEOPLE = [
  p('m1', 'Milena Cavichi'),
  p('m2', 'Milena Souza'),
  p('a1', 'Mariana Lima'),
  p('e1', 'Erich Noronha'),
  p('x', null),
]

describe('matchPerson', () => {
  it('nome completo, sem acento nem maiúsculas, é certeza', () => {
    expect(matchPerson('ERICH NORONHÁ', PEOPLE)).toMatchObject({ person: { id: 'e1' }, kind: 'exact' })
  })

  it('pedaço do nome, início de palavra e erro de digitação reconhecem uma pessoa só', () => {
    expect(matchPerson('cavichi', PEOPLE).person?.id).toBe('m1')
    expect(matchPerson('mari', PEOPLE).person?.id).toBe('a1')
    expect(matchPerson('marian', PEOPLE).person?.id).toBe('a1')
    expect(matchPerson('Mariane', PEOPLE).person?.id).toBe('a1')
    expect(matchPerson('Milena C', PEOPLE).person?.id).toBe('m1')
  })

  it('nome que serve para duas pessoas é ambíguo: devolve as candidatas, sem chutar', () => {
    const result = matchPerson('milena', PEOPLE)
    expect(result.person).toBeNull()
    expect(result.candidates.map((c) => c.id)).toEqual(['m1', 'm2'])
  })

  it('desconhecido, curto demais ou vazio não combinam com ninguém', () => {
    expect(matchPerson('zeca', PEOPLE).person).toBeNull()
    expect(matchPerson('m', PEOPLE).person).toBeNull()
    expect(matchPerson('', PEOPLE).person).toBeNull()
  })

  it('"de/da" não contam e a mesma palavra não serve duas vezes', () => {
    const people = [p('1', 'Ana da Silva')]
    expect(matchPerson('ana silva', people).person?.id).toBe('1')
    expect(matchPerson('ana ana', people).person).toBeNull()
  })
})

describe('hintText / splitNames', () => {
  it('mostra as candidatas só quando há mais de uma', () => {
    expect(hintText('milena', [PEOPLE[0]!, PEOPLE[1]!])).toBe(
      'milena (pode ser Milena Cavichi ou Milena Souza)',
    )
    expect(hintText('zeca', [])).toBe('zeca')
  })

  it('divide listas de nomes', () => {
    expect(splitNames('Mari e Erich, João & Ana / Zé ou Bia')).toEqual([
      'Mari',
      'Erich',
      'João',
      'Ana',
      'Zé',
      'Bia',
    ])
  })
})
