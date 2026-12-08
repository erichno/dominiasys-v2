import { describe, expect, it } from 'vitest'
import { splitTags, tagUses } from './template-tags'
import type { ParamDef, VariableDef } from './template'

const CATALOG: VariableDef[] = [
  { key: 'cliente_nome', label: 'Nome do cliente', group: 'Cliente' },
  { key: 'param_foro', label: 'Cidade do foro', group: 'Parâmetros' },
]
const PARAMS: ParamDef[] = [
  { key: 'param_foro', label: 'Cidade do foro', group: 'Parâmetros', kind: 'text', defaultValue: '' },
]

describe('splitTags', () => {
  const text = 'Para {{cliente_nome}} no foro de {{ param_foro }}.\nVer [preencher: prazo] e {{inventada}}.'

  it('devolve o texto idêntico quando os pedaços são juntados', () => {
    expect(
      splitTags(text, CATALOG, PARAMS)
        .map((p) => p.text)
        .join(''),
    ).toBe(text)
  })

  it('classifica variável, parâmetro, pendente e desconhecida', () => {
    const kinds = splitTags(text, CATALOG, PARAMS)
      .filter((p) => p.kind)
      .map((p) => [p.text, p.kind])
    expect(kinds).toEqual([
      ['{{cliente_nome}}', 'variavel'],
      ['{{ param_foro }}', 'parametro'],
      ['[preencher: prazo]', 'pendente'],
      ['{{inventada}}', 'desconhecida'],
    ])
  })

  it('texto sem marcação vira um pedaço comum só; vazio não gera pedaços', () => {
    expect(splitTags('só texto', CATALOG)).toEqual([{ text: 'só texto', kind: null }])
    expect(splitTags('', CATALOG)).toEqual([])
  })

  it('chave em maiúsculas é a mesma variável', () => {
    expect(splitTags('{{CLIENTE_NOME}}', CATALOG)[0]?.kind).toBe('variavel')
  })
})

describe('tagUses', () => {
  it('conta repetições, junta {{ x }} e {{x}} e põe os problemas primeiro', () => {
    const uses = tagUses(
      '{{cliente_nome}} {{ cliente_nome }} {{inventada}} [preencher: prazo] {{param_foro}}',
      CATALOG,
      PARAMS,
    )
    expect(uses.map((u) => [u.key, u.kind, u.count])).toEqual([
      ['inventada', 'desconhecida', 1],
      ['[preencher: prazo]', 'pendente', 1],
      ['param_foro', 'parametro', 1],
      ['cliente_nome', 'variavel', 2],
    ])
    expect(uses.find((u) => u.key === 'cliente_nome')?.label).toBe('Nome do cliente')
  })

  it('sem marcações, lista vazia', () => {
    expect(tagUses('nada aqui', CATALOG)).toEqual([])
  })
})
