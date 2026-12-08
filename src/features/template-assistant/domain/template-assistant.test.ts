import { describe, expect, it } from 'vitest'
import { assembleLines, joinPages, type TextItem } from './pdf-lines'
import {
  checkFile,
  checkSource,
  MAX_SOURCE_CHARS,
  normalizeSource,
  verifySuggestion,
  type TemplateSuggestion,
} from './template-assistant'

const item = (text: string, x: number, y: number, width = text.length * 5): TextItem => ({
  text,
  x,
  y,
  width,
  height: 10,
})

describe('checkFile', () => {
  it('aceita PDF (pelo tipo ou pela extensão) e texto', () => {
    expect(checkFile({ name: 'proposta.PDF', size: 1000, type: '' })).toEqual({ ok: true, value: 'pdf' })
    expect(checkFile({ name: 'x', size: 10, type: 'application/pdf' })).toEqual({ ok: true, value: 'pdf' })
    expect(checkFile({ name: 'a.txt', size: 10, type: 'text/plain' })).toEqual({ ok: true, value: 'texto' })
    expect(checkFile({ name: 'a.md', size: 10, type: '' })).toEqual({ ok: true, value: 'texto' })
  })

  it.each([
    ['vazio', { name: 'a.pdf', size: 0, type: '' }, 'file-empty'],
    ['grande', { name: 'a.pdf', size: 16 * 1024 * 1024, type: '' }, 'file-too-big'],
    ['Word', { name: 'a.docx', size: 10, type: '' }, 'file-unsupported'],
    ['imagem', { name: 'a.png', size: 10, type: 'image/png' }, 'file-unsupported'],
  ])('recusa arquivo %s', (_name, file, code) => {
    const result = checkFile(file)
    expect(!result.ok && result.error.code).toBe(code)
  })
})

describe('checkSource', () => {
  it('limpa o texto e aceita um tamanho razoável', () => {
    const result = checkSource(`  ${'Cláusula primeira do contrato. '.repeat(4)}\r\n\r\n\r\n\r\nFim  `)
    expect(result.ok && result.value).toContain('Fim')
    expect(result.ok && result.value).not.toContain('\n\n\n')
  })

  it('recusa texto curto (PDF escaneado) e texto grande demais', () => {
    const short = checkSource('quase nada')
    expect(!short.ok && short.error.code).toBe('source-too-short')
    const long = checkSource('a'.repeat(MAX_SOURCE_CHARS + 1))
    expect(!long.ok && long.error.code).toBe('source-too-long')
  })

  it('normalizeSource troca espaço sem quebra e corta espaços no fim das linhas', () => {
    expect(normalizeSource('a b  \nc')).toBe('a b\nc')
  })
})

describe('verifySuggestion', () => {
  const catalog = [{ key: 'cliente_nome', label: 'Nome', group: 'g' }]
  const suggestion = (body: string): TemplateSuggestion => ({
    name: 'n',
    description: '',
    body,
    replacements: [],
    review: [],
  })

  it('aceita variáveis do catálogo e marcações [preencher: …]', () => {
    expect(verifySuggestion(suggestion('{{cliente_nome}} [preencher: prazo]'), catalog).ok).toBe(true)
  })

  it('recusa modelo vazio e variável inexistente', () => {
    const empty = verifySuggestion(suggestion('  '), catalog)
    expect(!empty.ok && empty.error.code).toBe('suggestion-empty')
    const unknown = verifySuggestion(suggestion('{{inventada}}'), catalog)
    expect(!unknown.ok && unknown.error.message).toContain('inventada')
  })
})

describe('assembleLines', () => {
  it('junta os pedaços da mesma altura, da esquerda para a direita', () => {
    const text = assembleLines([item('mundo', 40, 700), item('Olá,', 0, 700), item('Segunda', 0, 688)])
    expect(text).toBe('Olá, mundo\nSegunda')
  })

  it('não coloca espaço dentro de uma palavra partida em pedaços colados', () => {
    expect(assembleLines([item('Con', 0, 700, 15), item('trato', 15, 700, 25)])).toBe('Contrato')
  })

  it('separa parágrafos por linha em branco quando o vão vertical é grande', () => {
    expect(assembleLines([item('Um', 0, 700), item('Dois', 0, 688), item('Três', 0, 640)])).toBe(
      'Um\nDois\n\nTrês',
    )
  })

  it('ignora pedaços vazios e página sem texto', () => {
    expect(assembleLines([item('  ', 0, 700)])).toBe('')
    expect(assembleLines([])).toBe('')
  })
})

describe('joinPages', () => {
  it('marca o começo de cada página e pula as vazias', () => {
    expect(joinPages(['A', '', 'C'])).toBe('----- página 1 -----\nA\n\n----- página 3 -----\nC')
  })
})
