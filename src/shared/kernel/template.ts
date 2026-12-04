import { formatCents, parseMoneyToCents } from './money'
import { countInWords } from './words'

/**
 * Motor de modelos de texto (proposta e contrato). `{{variavel}}` vira o valor na hora de gerar o documento;
 * variável conhecida sem valor vira um marcador visível `[preencher: …]`, que bloqueia o envio até ser
 * resolvido. O catálogo de variáveis é de cada feature: aqui só mora o mecanismo.
 */
export interface VariableDef {
  readonly key: string
  readonly label: string
  readonly group: string
}

const TOKEN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi

/** Chaves usadas no texto, sem repetição, na ordem em que aparecem. */
export function variablesIn(text: string): string[] {
  return [...new Set([...text.matchAll(TOKEN)].map((match) => (match[1] ?? '').toLowerCase()))]
}

const labelsOf = (catalog: readonly VariableDef[]) => new Map(catalog.map((v) => [v.key, v.label]))

/** Variáveis do texto que não existem no catálogo (provável erro de digitação). */
export function unknownVariables(text: string, catalog: readonly VariableDef[]): string[] {
  const labels = labelsOf(catalog)
  return variablesIn(text).filter((key) => !labels.has(key))
}

export const placeholderFor = (key: string, catalog: readonly VariableDef[]): string =>
  `[preencher: ${labelsOf(catalog).get(key) ?? key}]`

/** Marcador deixado no texto onde faltou informação. */
export const PLACEHOLDER_PATTERN = /\[preencher: [^\]]+\]/g

export const pendingPlaceholders = (text: string): string[] => [
  ...new Set(text.match(PLACEHOLDER_PATTERN) ?? []),
]

/**
 * Preenche o modelo. Variável conhecida sem valor vira `[preencher: …]`; variável desconhecida fica como
 * está (aparece no texto e na lista `unknown`, para a tela avisar).
 */
export function renderTemplate(
  body: string,
  values: Readonly<Record<string, string>>,
  catalog: readonly VariableDef[],
): { text: string; unknown: string[] } {
  const labels = labelsOf(catalog)
  const unknown: string[] = []
  const text = body.replace(TOKEN, (token, rawKey: string) => {
    const key = rawKey.toLowerCase()
    if (!labels.has(key)) {
      unknown.push(key)
      return token
    }
    const value = (values[key] ?? '').trim()
    return value === '' ? placeholderFor(key, catalog) : value
  })
  return { text, unknown: [...new Set(unknown)] }
}

export type Block =
  | { readonly type: 'heading'; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'list'; readonly items: readonly string[] }
  /** Linha `---`: o que vem depois começa em folha nova na impressão. */
  | { readonly type: 'pagebreak' }

/**
 * Texto → blocos para exibir. Sintaxe mínima: linha começando com `# ` é título; linhas com `- ` formam uma
 * lista; `---` quebra a página; o resto são parágrafos separados por linha em branco. (Negrito inline: ver
 * `parseInline`.)
 */
export function parseBlocks(text: string): Block[] {
  const blocks: Block[] = []
  let paragraph: string[] = []
  let list: string[] = []
  const flush = () => {
    if (paragraph.length > 0) blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
    if (list.length > 0) blocks.push({ type: 'list', items: list })
    paragraph = []
    list = []
  }
  for (const line of text.split('\n')) {
    const trimmed = line.trim()
    if (trimmed === '') flush()
    else if (trimmed === '---') {
      flush()
      blocks.push({ type: 'pagebreak' })
    } else if (trimmed.startsWith('# ')) {
      flush()
      blocks.push({ type: 'heading', text: trimmed.slice(2).trim() })
    } else if (trimmed.startsWith('- ')) {
      if (paragraph.length > 0) {
        blocks.push({ type: 'paragraph', text: paragraph.join('\n') })
        paragraph = []
      }
      list.push(trimmed.slice(2).trim())
    } else {
      if (list.length > 0) {
        blocks.push({ type: 'list', items: list })
        list = []
      }
      paragraph.push(trimmed)
    }
  }
  flush()
  return blocks
}

export interface InlineSegment {
  readonly text: string
  readonly bold: boolean
}

/**
 * Negrito inline: `**texto**`. Asteriscos sem par ficam como estão. Vira React no componente de exibição
 * (nada de HTML de entrada).
 */
export function parseInline(text: string): InlineSegment[] {
  const segments: InlineSegment[] = []
  const pattern = /\*\*([^*\n]+?)\*\*/g
  let last = 0
  for (const match of text.matchAll(pattern)) {
    const start = match.index ?? 0
    if (start > last) segments.push({ text: text.slice(last, start), bold: false })
    segments.push({ text: match[1] ?? '', bold: true })
    last = start + match[0].length
  }
  if (last < text.length) segments.push({ text: text.slice(last), bold: false })
  return segments
}

/**
 * Parâmetro: variável que a pessoa informa ao gerar o documento (com um valor sugerido). `count` é um número
 * que o documento escreve como "60 (sessenta)"; `money`, em reais ("R$ 150,00").
 */
export interface ParamDef extends VariableDef {
  readonly kind: 'text' | 'count' | 'money' | 'longtext'
  readonly defaultValue: string
  readonly hint?: string
}

/** Como o parâmetro entra no texto. Valor em branco continua em branco (vira "preencher"). */
export function formatParam(param: ParamDef, raw: string): string {
  const value = raw.trim()
  if (value === '') return ''
  if (param.kind === 'count') return /^\d+$/.test(value) ? countInWords(Number(value)) : value
  if (param.kind === 'money') {
    const cents = parseMoneyToCents(value)
    return cents === null || cents === 0 ? '' : formatCents(cents)
  }
  return value
}

/** Valores das variáveis de parâmetro, a partir do que foi digitado (chave → texto). */
export function paramValues(
  params: readonly ParamDef[],
  raw: Readonly<Record<string, string>>,
): Record<string, string> {
  return Object.fromEntries(params.map((param) => [param.key, formatParam(param, raw[param.key] ?? '')]))
}

/** Parâmetros que o texto usa, na ordem do catálogo de parâmetros. */
export function paramsUsedBy(body: string, params: readonly ParamDef[]): ParamDef[] {
  const used = new Set(variablesIn(body))
  return params.filter((param) => used.has(param.key))
}
