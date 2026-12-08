// IA de Finanças (classificar linhas do extrato, analisar o Balanço do ano) — regras PURAS, testadas com Vitest.
// A IA nunca grava nada: devolve sugestões que a pessoa aprova na tela. Só números agregados e descrições
// limpas (sem CPF/CNPJ nem sequências de dígitos) saem daqui.
import { field, str } from '../_shared/json.ts'

export const MAX_LINES = 50
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/** CPF/CNPJ (inclusive mascarado) e sequências longas de dígitos não precisam sair daqui. */
export const scrub = (s: string) =>
  s
    .replace(/[\d*.]{3,}[-/]?[\d*]{0,4}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

export type ClassifyLine = {
  id: string
  description: string
  cents: number
  date: string
  examples: { description: string; category_id: string | null; ignored: boolean; title: string }[]
}

const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : [])

/** Linhas pedidas pelo painel, limpas e limitadas (até 50; até 4 exemplos cada). */
export function parseClassifyLines(body: Record<string, unknown>): ClassifyLine[] {
  return list(body.lines)
    .slice(0, MAX_LINES)
    .map((l) => ({
      id: str(field(l, 'id'), 40),
      description: scrub(str(field(l, 'description'), 200)),
      cents: Math.round(Number(field(l, 'amount_cents')) || 0),
      date: str(field(l, 'date'), 10),
      examples: list(field(l, 'examples'))
        .slice(0, 4)
        .map((e) => {
          const cat = field(e, 'category_id')
          return {
            description: scrub(str(field(e, 'description'), 200)),
            category_id: typeof cat === 'string' && UUID.test(cat) ? cat : null,
            ignored: field(e, 'ignored') === true,
            title: str(field(e, 'title'), 120),
          }
        }),
    }))
    .filter((l) => l.id && l.cents !== 0 && l.description)
}

export type Category = { id: string; kind: 'entrada' | 'saida'; name: string }

const CLASSIFY_FORMAT =
  '{"items": [{"id": string, "action": "criar"|"ignorar", "category_id": string|null, "title": string, "confidence": number, "reason": string}]}'

export function classifyUserMessage(categories: Category[], lines: ClassifyLine[]): string {
  return [
    'Categorias (id | tipo | nome):',
    ...categories.map((c) => `${c.id} | ${c.kind} | ${c.name}`),
    '',
    'Linhas a classificar:',
    ...lines.map((l) => {
      const ex = l.examples
        .map(
          (e) =>
            `   - "${e.description}" → ${e.ignored ? 'IGNORADA' : `${e.category_id ?? '?'} ("${e.title}")`}`,
        )
        .join('\n')
      return `id ${l.id} | ${l.cents > 0 ? 'ENTRADA' : 'SAÍDA'} | R$ ${(Math.abs(l.cents) / 100).toFixed(2)} | ${l.date} | ${l.description}${ex ? `\n  Decisões anteriores parecidas:\n${ex}` : ''}`
    }),
    '',
    `Responda SÓ com um JSON neste formato:\n${CLASSIFY_FORMAT}`,
  ].join('\n')
}

export type ClassifyItem = {
  id: string
  action: 'criar' | 'ignorar'
  category_id: string | null
  title: string
  confidence: number
  reason: string
}

/**
 * Confere a resposta: só linhas pedidas; categoria inventada ou do tipo errado (custo numa entrada, por
 * exemplo) não passa; a IA nunca chega à faixa "pronta" (confiança no máximo 0,8).
 */
export function acceptClassify(
  parsed: unknown,
  lines: ClassifyLine[],
  categories: Category[],
): ClassifyItem[] {
  const byId = new Map(lines.map((l) => [l.id, l]))
  const kindById = new Map(categories.map((c) => [c.id, c.kind]))
  const out: ClassifyItem[] = []
  for (const i of list(field(parsed, 'items'))) {
    const line = byId.get(str(field(i, 'id'), 40))
    if (!line) continue
    const action = field(i, 'action') === 'ignorar' ? 'ignorar' : 'criar'
    const cat = field(i, 'category_id')
    const okCat =
      typeof cat === 'string' && kindById.get(cat) === (line.cents > 0 ? 'entrada' : 'saida') ? cat : null
    if (action === 'criar' && !okCat) continue
    out.push({
      id: line.id,
      action,
      category_id: action === 'criar' ? okCat : null,
      title: str(field(i, 'title'), 120),
      confidence: Math.min(0.8, Math.max(0, Number(field(i, 'confidence')) || 0)),
      reason: str(field(i, 'reason'), 120),
    })
  }
  return out
}

/** Só números e textos curtos chegam à IA (o painel já manda agregado; aqui o formato é conferido de novo). */
export function cleanData(v: unknown, depth = 0): unknown {
  if (depth > 5) return null
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 100) / 100 : null
  if (typeof v === 'string') return scrub(v.slice(0, 80))
  if (typeof v === 'boolean' || v === null) return v
  if (Array.isArray(v)) return v.slice(0, 80).map((x) => cleanData(x, depth + 1))
  if (typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v as Record<string, unknown>)
        .slice(0, 40)
        .map(([k, x]) => [k.slice(0, 40), cleanData(x, depth + 1)]),
    )
  return null
}

const INSIGHT_FORMAT =
  '{"summary": string (o retrato do ano em até 3 frases), "insights": [{"kind": "alerta"|"oportunidade"|"observacao", "title": string (até 10 palavras), "detail": string (o que os números mostram, citando valores e meses, até 45 palavras), "action": string (o que fazer, concreto, até 30 palavras)}] (4 a 8 itens, os mais importantes primeiro)}'

export function insightsUserMessage(data: unknown, question: string): string {
  return [
    'Números do Balanço do ano (valores em reais; regime de caixa: o que entrou e saiu das contas; fatura de cartão repartida pelas categorias dos itens):',
    JSON.stringify(data),
    question ? `Pergunta de quem administra: ${question}` : '',
    `Responda SÓ com um JSON neste formato:\n${INSIGHT_FORMAT}`,
  ]
    .filter(Boolean)
    .join('\n\n')
}

export type Insight = {
  kind: 'alerta' | 'oportunidade' | 'observacao'
  title: string
  detail: string
  action: string
}

export function acceptInsights(parsed: unknown): { summary: string; insights: Insight[] } {
  const kinds = ['alerta', 'oportunidade', 'observacao']
  const insights = list(field(parsed, 'insights'))
    .slice(0, 10)
    .map((i) => {
      const kind = field(i, 'kind')
      return {
        kind: (typeof kind === 'string' && kinds.includes(kind) ? kind : 'observacao') as Insight['kind'],
        title: str(field(i, 'title'), 100),
        detail: str(field(i, 'detail'), 500),
        action: str(field(i, 'action'), 300),
      }
    })
    .filter((i) => i.title && i.detail)
  return { summary: str(field(parsed, 'summary'), 600), insights }
}
