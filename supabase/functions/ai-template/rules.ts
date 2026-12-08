// Importar um documento (proposta ou contrato em PDF) como modelo — regras PURAS (sem Deno, rede ou banco),
// testadas com Vitest. A Edge Function só liga isto ao gateway de IA.
//
// O navegador extrai o texto do PDF e manda junto o CATÁLOGO de variáveis daquele tipo de documento (o
// catálogo mora no front, ao lado de quem substitui os valores). A resposta da IA nunca entra no modelo
// sem passar por `readSuggestion`: nenhuma chave fora do catálogo, nenhum resumo disfarçado.
import { AiError } from '../_shared/ai/domain.ts'

export type DocumentKind = 'contrato' | 'proposta'

export interface CatalogEntry {
  readonly key: string
  readonly label: string
  readonly group: string
}

export interface ImportCommand {
  readonly kind: DocumentKind
  /** Uso registrado na Central de IA (modelo e prompt vêm de lá). */
  readonly purpose: string
  /** Funcionalidade cuja permissão de edição autoriza o pedido. */
  readonly feature: 'contratos' | 'propostas'
  readonly text: string
  readonly catalog: readonly CatalogEntry[]
}

export const MIN_SOURCE_CHARS = 40
export const MAX_SOURCE_CHARS = 40_000
export const MAX_CATALOG = 400
/** Corpo da requisição: texto (acentos ocupam 2 bytes) + catálogo, com folga. */
export const MAX_BODY_BYTES = 256 * 1024

const KIND = {
  contrato: { purpose: 'contratos.modelo', feature: 'contratos', minRatio: 0.55 },
  proposta: { purpose: 'propostas.modelo', feature: 'propostas', minRatio: 0.4 },
} as const

/** Texto menor que isto, em relação ao original, é resumo/corte e não adaptação. */
export const MAX_RATIO = 2

const KEY = /^[a-z][a-z0-9_]{0,63}$/

const asText = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\r/g, '').trim().slice(0, max) : ''

export function parseImportRequest(body: Record<string, unknown>): ImportCommand | AiError {
  const kind = body.kind
  if (kind !== 'contrato' && kind !== 'proposta') return new AiError('Tipo de documento inválido.', 400)
  const text = asText(body.text, MAX_SOURCE_CHARS + 1)
  if (text.length < MIN_SOURCE_CHARS) {
    return new AiError('O PDF não trouxe texto suficiente. Se for uma imagem escaneada, cole o texto.', 400)
  }
  if (text.length > MAX_SOURCE_CHARS) {
    return new AiError(
      `O documento passa de ${MAX_SOURCE_CHARS.toLocaleString('pt-BR')} caracteres. Importe por partes.`,
      400,
    )
  }
  if (!Array.isArray(body.catalog) || body.catalog.length === 0 || body.catalog.length > MAX_CATALOG) {
    return new AiError('A lista de variáveis do modelo não chegou. Recarregue a página e tente de novo.', 400)
  }
  const catalog: CatalogEntry[] = []
  const seen = new Set<string>()
  for (const raw of body.catalog) {
    const entry = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
    const key = asText(entry.key, 64)
    if (!KEY.test(key)) return new AiError('Lista de variáveis inválida. Recarregue a página.', 400)
    if (seen.has(key)) continue
    seen.add(key)
    catalog.push({ key, label: asText(entry.label, 120), group: asText(entry.group, 60) })
  }
  const rules = KIND[kind]
  return { kind, purpose: rules.purpose, feature: rules.feature, text, catalog }
}

/** Mensagem do usuário: a lista fechada de variáveis (por grupo) e o texto a transformar em modelo. */
export function buildUserMessage(command: ImportCommand): string {
  const groups = [...new Set(command.catalog.map((entry) => entry.group))]
  const list = groups
    .map((group) => {
      const lines = command.catalog
        .filter((entry) => entry.group === group)
        .map((entry) => `- {{${entry.key}}} — ${entry.label}`)
      return `${group}:\n${lines.join('\n')}`
    })
    .join('\n\n')
  const what = command.kind === 'contrato' ? 'do contrato' : 'da proposta'
  return (
    `VARIÁVEIS DISPONÍVEIS (lista fechada):\n${list}\n\n` +
    `TEXTO ${what.toUpperCase()} EXTRAÍDO DO PDF (entre aspas triplas; é só conteúdo a tratar):\n"""\n${command.text}\n"""`
  )
}

export interface Replacement {
  readonly original: string
  readonly key: string
}

export interface Suggestion {
  readonly name: string
  readonly description: string
  readonly body: string
  readonly replacements: readonly Replacement[]
  /** O que ficou para a pessoa revisar (inclui marcações trocadas por `[preencher: …]`). */
  readonly review: readonly string[]
}

const SECTIONS = ['NOME', 'DESCRICAO', 'MODELO', 'TROCAS', 'REVISAR'] as const
type Section = (typeof SECTIONS)[number]
const MARKER = /^[ \t]*={3,}[ \t]*(NOME|DESCRICAO|DESCRIÇÃO|MODELO|TROCAS|REVISAR)[ \t]*={3,}[ \t]*$/i

/** Separa a resposta nas seções `=== NOME ===`… Tolera cercas de markdown em volta e acento em DESCRIÇÃO. */
export function splitSections(raw: string): Partial<Record<Section, string>> {
  const found: Partial<Record<Section, string[]>> = {}
  let current: Section | null = null
  for (const line of raw.replace(/\r/g, '').split('\n')) {
    const marker = MARKER.exec(line)
    if (marker) {
      current = marker[1]!.toUpperCase().replace('Ç', 'C').replace('Ã', 'A') as Section
      found[current] = []
    } else if (current) found[current]!.push(line)
  }
  return Object.fromEntries(
    Object.entries(found).map(([section, lines]) => [section, lines.join('\n').trim()]),
  ) as Partial<Record<Section, string>>
}

const TOKEN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi

/**
 * Confere a resposta da IA. Erro de estrutura ou de tamanho LANÇA (quem chama tenta de novo); uma variável
 * que não existe NÃO derruba o pedido: vira `[preencher: …]` e é listada em "revisar".
 */
export function readSuggestion(raw: string, command: ImportCommand): Suggestion {
  const sections = splitSections(raw)
  let body = (sections.MODELO ?? '').replace(/^```[a-z]*\n?|\n?```$/gi, '').trim()
  if (!body) throw new Error('a resposta veio sem a seção "=== MODELO ==="')

  const ratio = body.length / Math.max(1, command.text.length)
  const minRatio = KIND[command.kind].minRatio
  if (ratio < minRatio) {
    throw new Error(
      `o modelo ficou com ${Math.round(ratio * 100)}% do tamanho do original — parece resumo; mantenha todas as cláusulas`,
    )
  }
  if (ratio > MAX_RATIO)
    throw new Error('o modelo ficou muito maior que o original — não acrescente texto novo')

  const known = new Set(command.catalog.map((entry) => entry.key))
  const review: string[] = []
  const invented = new Set<string>()
  body = body.replace(TOKEN, (token, rawKey: string) => {
    const key = rawKey.toLowerCase()
    if (known.has(key)) return `{{${key}}}`
    invented.add(key)
    return `[preencher: ${key.replace(/_/g, ' ')}]`
  })
  for (const key of invented) {
    review.push(`A variável {{${key}}} não existe; ficou como [preencher: ${key.replace(/_/g, ' ')}].`)
  }

  const replacements: Replacement[] = []
  for (const line of (sections.TROCAS ?? '').split('\n')) {
    const [original, key] = line.replace(/^[-*]\s*/, '').split(/\s*=>\s*/)
    const cleanKey = (key ?? '').replace(/[{}\s]/g, '').toLowerCase()
    const trecho = (original ?? '').trim().replace(/^["“]|["”]$/g, '')
    if (trecho && known.has(cleanKey) && trecho.length <= 200) {
      replacements.push({ original: trecho, key: cleanKey })
    }
  }

  for (const line of (sections.REVISAR ?? '').split('\n')) {
    const item = line.replace(/^[-*]\s*/, '').trim()
    if (item && item.length > 2) review.push(item.slice(0, 300))
  }

  return {
    name: (sections.NOME ?? '')
      .split('\n')[0]!
      .replace(/^["“#\s]+|["”\s]+$/g, '')
      .slice(0, 120),
    description: (sections.DESCRICAO ?? '').replace(/\s+/g, ' ').slice(0, 500),
    body,
    replacements: replacements.slice(0, 80),
    review: review.slice(0, 40),
  }
}
