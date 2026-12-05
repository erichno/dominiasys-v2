import { describe, expect, it } from 'vitest'
import { AiError } from '../_shared/ai/domain.ts'
import {
  buildUserMessage,
  MAX_SOURCE_CHARS,
  parseImportRequest,
  readSuggestion,
  splitSections,
  type ImportCommand,
} from './rules.ts'

const catalog = [
  { key: 'cliente_nome', label: 'Nome do cliente', group: 'Contratante' },
  { key: 'proposta_valor_total', label: 'Valor total', group: 'Valores' },
]
const source = 'Contrato entre ACME Ltda e a Domínia. O valor total é R$ 5.000,00. '.repeat(6)
const command = (patch: Partial<ImportCommand> = {}): ImportCommand => ({
  kind: 'contrato',
  purpose: 'contratos.modelo',
  feature: 'contratos',
  text: source,
  catalog,
  ...patch,
})

const answer = (body: string, extra = '') =>
  `=== NOME ===\nPrestação de serviços\n=== DESCRICAO ===\nContrato padrão.\n=== MODELO ===\n${body}\n=== TROCAS ===\nACME Ltda => cliente_nome\nR$ 5.000,00 => {{proposta_valor_total}}\n=== REVISAR ===\n- Prazo ficou fixo.\n${extra}`

const goodBody = source
  .replace(/ACME Ltda/g, '{{cliente_nome}}')
  .replace(/R\$ 5\.000,00/g, '{{proposta_valor_total}}')

describe('parseImportRequest', () => {
  const ok = { kind: 'contrato', text: source, catalog }

  it('aceita um pedido completo e escolhe o uso e a permissão pelo tipo', () => {
    const parsed = parseImportRequest(ok)
    expect(parsed).not.toBeInstanceOf(AiError)
    expect(parsed).toMatchObject({ purpose: 'contratos.modelo', feature: 'contratos' })
    expect(parseImportRequest({ ...ok, kind: 'proposta' })).toMatchObject({
      purpose: 'propostas.modelo',
      feature: 'propostas',
    })
  })

  it.each([
    ['tipo inválido', { ...ok, kind: 'recibo' }],
    ['texto curto', { ...ok, text: 'pouco' }],
    ['texto grande demais', { ...ok, text: 'a'.repeat(MAX_SOURCE_CHARS + 5) }],
    ['sem catálogo', { ...ok, catalog: [] }],
    ['chave inválida no catálogo', { ...ok, catalog: [{ key: 'Cliente Nome', label: 'x', group: 'g' }] }],
  ])('recusa %s', (_name, body) => {
    expect(parseImportRequest(body)).toBeInstanceOf(AiError)
  })

  it('ignora chaves repetidas do catálogo', () => {
    const parsed = parseImportRequest({ ...ok, catalog: [...catalog, catalog[0]] }) as ImportCommand
    expect(parsed.catalog).toHaveLength(2)
  })
})

describe('buildUserMessage', () => {
  it('lista as variáveis por grupo e envolve o texto em aspas triplas', () => {
    const message = buildUserMessage(command())
    expect(message).toContain('Contratante:\n- {{cliente_nome}} — Nome do cliente')
    expect(message).toContain('Valores:\n- {{proposta_valor_total}} — Valor total')
    expect(message).toContain(`"""\n${source}\n"""`)
  })
})

describe('splitSections', () => {
  it('separa as seções, aceitando DESCRIÇÃO com acento', () => {
    const parts = splitSections('=== NOME ===\nA\n=== DESCRIÇÃO ===\nB\n=== MODELO ===\nC\nD')
    expect(parts).toEqual({ NOME: 'A', DESCRICAO: 'B', MODELO: 'C\nD' })
  })
})

describe('readSuggestion', () => {
  it('devolve nome, descrição, modelo, trocas e itens a revisar', () => {
    const suggestion = readSuggestion(answer(goodBody), command())
    expect(suggestion.name).toBe('Prestação de serviços')
    expect(suggestion.description).toBe('Contrato padrão.')
    expect(suggestion.body).toContain('{{cliente_nome}}')
    expect(suggestion.replacements).toEqual([
      { original: 'ACME Ltda', key: 'cliente_nome' },
      { original: 'R$ 5.000,00', key: 'proposta_valor_total' },
    ])
    expect(suggestion.review).toEqual(['Prazo ficou fixo.'])
  })

  it('variável inventada vira [preencher: …] e é avisada, sem derrubar o pedido', () => {
    const body = `${goodBody} Garantia de {{garantia_dias}} dias.`
    const suggestion = readSuggestion(answer(body), command())
    expect(suggestion.body).toContain('[preencher: garantia dias]')
    expect(suggestion.body).not.toContain('{{garantia_dias}}')
    expect(suggestion.review[0]).toContain('{{garantia_dias}} não existe')
  })

  it('normaliza variável com espaços ou maiúsculas', () => {
    const suggestion = readSuggestion(
      answer(goodBody.replace('{{cliente_nome}}', '{{ CLIENTE_NOME }}')),
      command(),
    )
    expect(suggestion.body).toContain('{{cliente_nome}}')
  })

  it('recusa resposta sem a seção do modelo', () => {
    expect(() => readSuggestion('=== NOME ===\nA', command())).toThrow(/MODELO/)
  })

  it('recusa um resumo (muito menor que o original)', () => {
    expect(() => readSuggestion(answer('{{cliente_nome}} contrata.'), command())).toThrow(/resumo/)
  })

  it('recusa texto acrescentado (muito maior que o original)', () => {
    expect(() => readSuggestion(answer(goodBody.repeat(3)), command())).toThrow(/maior/)
  })

  it('proposta tolera encolher mais (tabelas de preço saem do texto)', () => {
    const shrunk = goodBody.slice(0, Math.floor(source.length * 0.5))
    expect(() => readSuggestion(answer(shrunk), command({ kind: 'proposta' }))).not.toThrow()
    expect(() => readSuggestion(answer(shrunk), command())).toThrow(/resumo/)
  })

  it('descarta trocas com chave fora do catálogo e tira a cerca de markdown', () => {
    const raw = `=== MODELO ===\n\`\`\`\n${goodBody}\n\`\`\`\n=== TROCAS ===\nx => inventada`
    const suggestion = readSuggestion(raw, command())
    expect(suggestion.replacements).toEqual([])
    expect(suggestion.body.startsWith('Contrato')).toBe(true)
  })
})
