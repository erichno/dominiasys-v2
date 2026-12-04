import { describe, expect, it } from 'vitest'
import { STARTER_TEMPLATES } from './starter-template'
import { parseBlocks, pendingPlaceholders, renderTemplate, unknownVariables, variablesIn } from './variables'

describe('renderTemplate', () => {
  it('preenche as variáveis, com ou sem espaços e em qualquer caixa', () => {
    const { text, unknown } = renderTemplate('Olá {{cliente_nome}}, {{ Cliente_Nome }}!', {
      cliente_nome: 'Acme',
    })
    expect(text).toBe('Olá Acme, Acme!')
    expect(unknown).toEqual([])
  })

  it('variável conhecida sem valor vira marcador visível', () => {
    const { text } = renderTemplate('CNPJ {{cliente_documento}}', { cliente_documento: '  ' })
    expect(text).toBe('CNPJ [preencher: CNPJ/CPF do cliente]')
    expect(pendingPlaceholders(text)).toEqual(['[preencher: CNPJ/CPF do cliente]'])
  })

  it('variável desconhecida fica no texto e é reportada', () => {
    const { text, unknown } = renderTemplate('{{cliente_nme}} e {{cliente_nome}}', { cliente_nome: 'Acme' })
    expect(text).toBe('{{cliente_nme}} e Acme')
    expect(unknown).toEqual(['cliente_nme'])
  })

  it('lista as variáveis usadas e as desconhecidas', () => {
    expect(variablesIn('{{a}} {{cliente_nome}} {{a}}')).toEqual(['a', 'cliente_nome'])
    expect(unknownVariables('{{a}} {{cliente_nome}}')).toEqual(['a'])
  })

  it.each(STARTER_TEMPLATES.map((starter) => [starter.name, starter.body] as const))(
    'o modelo de partida “%s” só usa variáveis do catálogo',
    (_name, body) => {
      expect(unknownVariables(body)).toEqual([])
    },
  )
})

describe('parseBlocks', () => {
  it('separa títulos, parágrafos e listas', () => {
    expect(parseBlocks('# Objeto\n\nTexto linha 1\nlinha 2\n\n- a\n- b\n\nFim')).toEqual([
      { type: 'heading', text: 'Objeto' },
      { type: 'paragraph', text: 'Texto linha 1\nlinha 2' },
      { type: 'list', items: ['a', 'b'] },
      { type: 'paragraph', text: 'Fim' },
    ])
  })

  it('lista colada num parágrafo vira bloco próprio', () => {
    expect(parseBlocks('Itens:\n- a\n- b')).toEqual([
      { type: 'paragraph', text: 'Itens:' },
      { type: 'list', items: ['a', 'b'] },
    ])
  })
})
