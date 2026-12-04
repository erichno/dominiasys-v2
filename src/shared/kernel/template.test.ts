import { describe, expect, it } from 'vitest'
import {
  formatParam,
  paramsUsedBy,
  paramValues,
  parseBlocks,
  parseInline,
  pendingPlaceholders,
  renderTemplate,
  unknownVariables,
  variablesIn,
  type ParamDef,
  type VariableDef,
} from './template'

const CATALOG: VariableDef[] = [
  { key: 'nome', label: 'Nome', group: 'A' },
  { key: 'doc', label: 'Documento', group: 'A' },
]

describe('renderTemplate', () => {
  it('preenche variáveis, com ou sem espaços e em qualquer caixa', () => {
    expect(renderTemplate('Olá {{nome}}, {{ Nome }}!', { nome: 'Acme' }, CATALOG)).toEqual({
      text: 'Olá Acme, Acme!',
      unknown: [],
    })
  })

  it('conhecida sem valor vira marcador; desconhecida fica e é reportada', () => {
    const { text, unknown } = renderTemplate('{{doc}} {{nme}}', { doc: ' ' }, CATALOG)
    expect(text).toBe('[preencher: Documento] {{nme}}')
    expect(unknown).toEqual(['nme'])
    expect(pendingPlaceholders(text)).toEqual(['[preencher: Documento]'])
  })

  it('lista as variáveis usadas e as desconhecidas', () => {
    expect(variablesIn('{{a}} {{nome}} {{a}}')).toEqual(['a', 'nome'])
    expect(unknownVariables('{{a}} {{nome}}', CATALOG)).toEqual(['a'])
  })
})

describe('parseBlocks', () => {
  it('separa títulos, parágrafos e listas', () => {
    expect(parseBlocks('# Objeto\n\nTexto 1\nlinha 2\n\n- a\n- b\n\nFim')).toEqual([
      { type: 'heading', text: 'Objeto' },
      { type: 'paragraph', text: 'Texto 1\nlinha 2' },
      { type: 'list', items: ['a', 'b'] },
      { type: 'paragraph', text: 'Fim' },
    ])
  })
})

describe('quebra de página', () => {
  it('--- vira bloco próprio, também colado ao texto', () => {
    expect(parseBlocks('Fim\n---\n# Anexo')).toEqual([
      { type: 'paragraph', text: 'Fim' },
      { type: 'pagebreak' },
      { type: 'heading', text: 'Anexo' },
    ])
  })
})

describe('parseInline', () => {
  it('marca o negrito', () => {
    expect(parseInline('M1 — **Fundação:** base e acessos.')).toEqual([
      { text: 'M1 — ', bold: false },
      { text: 'Fundação:', bold: true },
      { text: ' base e acessos.', bold: false },
    ])
  })

  it('asterisco sem par fica como está', () => {
    expect(parseInline('a ** b')).toEqual([{ text: 'a ** b', bold: false }])
  })

  it('texto sem marcação é um segmento só', () => {
    expect(parseInline('simples')).toEqual([{ text: 'simples', bold: false }])
  })
})

const PARAMS: ParamDef[] = [
  { key: 'dias', label: 'Dias', group: 'P', kind: 'count', defaultValue: '60' },
  { key: 'hora', label: 'Hora', group: 'P', kind: 'money', defaultValue: '' },
  { key: 'foro', label: 'Foro', group: 'P', kind: 'text', defaultValue: '' },
]

describe('parâmetros', () => {
  it('escreve número por extenso e valor em reais', () => {
    expect(formatParam(PARAMS[0] as ParamDef, '60')).toBe('60 (sessenta)')
    expect(formatParam(PARAMS[1] as ParamDef, '150')).toBe('R$ 150,00')
    expect(formatParam(PARAMS[2] as ParamDef, '  Taubaté ')).toBe('Taubaté')
  })

  it('em branco (ou inválido) continua em branco, para virar "preencher"', () => {
    expect(formatParam(PARAMS[0] as ParamDef, ' ')).toBe('')
    expect(formatParam(PARAMS[1] as ParamDef, 'abc')).toBe('')
    expect(formatParam(PARAMS[1] as ParamDef, '0')).toBe('')
  })

  it('count que não é inteiro fica como digitado', () => {
    expect(formatParam(PARAMS[0] as ParamDef, '2 meses')).toBe('2 meses')
  })

  it('monta os valores e lista os parâmetros usados', () => {
    expect(paramValues(PARAMS, { dias: '5' })).toEqual({ dias: '5 (cinco)', hora: '', foro: '' })
    expect(paramsUsedBy('{{foro}} e {{dias}} e {{outra}}', PARAMS).map((p) => p.key)).toEqual([
      'dias',
      'foro',
    ])
  })
})
