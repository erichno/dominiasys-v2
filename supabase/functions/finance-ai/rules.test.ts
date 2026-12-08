import {
  acceptClassify,
  acceptInsights,
  classifyUserMessage,
  cleanData,
  parseClassifyLines,
  scrub,
} from './rules.ts'

const CAT_IN = '11111111-1111-4111-8111-111111111111'
const CAT_OUT = '22222222-2222-4222-8222-222222222222'
const categories = [
  { id: CAT_IN, kind: 'entrada' as const, name: 'Consulting' },
  { id: CAT_OUT, kind: 'saida' as const, name: 'Softwares' },
]

describe('finance-ai/rules', () => {
  it('limpa CPF/CNPJ e números longos antes de mandar à IA', () => {
    expect(scrub('PIX REC ANA 123.456.789-00 conta 99887766')).toBe('PIX REC ANA conta')
  })

  it('linhas: até 50, sem linha vazia ou zerada; exemplo com categoria inválida vira null', () => {
    const lines = parseClassifyLines({
      lines: [
        {
          id: 'a',
          description: 'ADOBE',
          amount_cents: -9900,
          date: '2026-03-01',
          examples: [{ description: 'ADOBE', category_id: 'x', title: 'Adobe' }],
        },
        { id: 'b', description: '', amount_cents: 100 },
        { id: 'c', description: 'Zero', amount_cents: 0 },
      ],
    })
    expect(lines.map((l) => l.id)).toEqual(['a'])
    expect(lines[0]?.examples[0]?.category_id).toBeNull()
    expect(classifyUserMessage(categories, lines)).toContain('SAÍDA | R$ 99.00')
  })

  it('resposta: categoria do tipo errado ou inventada não passa; confiança no máximo 0,8', () => {
    const lines = parseClassifyLines({
      lines: [
        { id: 'a', description: 'ADOBE', amount_cents: -9900, date: '2026-03-01' },
        { id: 'b', description: 'CLIENTE', amount_cents: 50000, date: '2026-03-01' },
        { id: 'c', description: 'TRANSF', amount_cents: -100, date: '2026-03-01' },
      ],
    })
    const items = acceptClassify(
      {
        items: [
          {
            id: 'a',
            action: 'criar',
            category_id: CAT_OUT,
            title: 'Adobe',
            confidence: 0.99,
            reason: 'software',
          },
          { id: 'b', action: 'criar', category_id: CAT_OUT, title: 'x', confidence: 0.5 },
          { id: 'c', action: 'ignorar', category_id: null, title: '', confidence: 0.6 },
          { id: 'zzz', action: 'criar', category_id: CAT_IN },
        ],
      },
      lines,
      categories,
    )
    expect(items.map((i) => [i.id, i.action, i.category_id, i.confidence])).toEqual([
      ['a', 'criar', CAT_OUT, 0.8],
      ['c', 'ignorar', null, 0.6],
    ])
  })

  it('análise: dados só com números e textos curtos; tipos desconhecidos viram observação', () => {
    expect(cleanData({ a: 1.234, b: 'Cliente 123.456.789-00', c: [true, null, { d: Infinity }] })).toEqual({
      a: 1.23,
      b: 'Cliente',
      c: [true, null, { d: null }],
    })
    const r = acceptInsights({
      summary: 'Ano bom',
      insights: [{ kind: 'xpto', title: 'T', detail: 'D', action: 'A' }, { title: '' }],
    })
    expect(r).toEqual({
      summary: 'Ano bom',
      insights: [{ kind: 'observacao', title: 'T', detail: 'D', action: 'A' }],
    })
  })
})
