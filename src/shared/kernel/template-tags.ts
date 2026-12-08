import type { ParamDef, VariableDef } from './template'

/**
 * Marcações de um texto de modelo, para destacar na edição:
 *  - `variavel`: `{{chave}}` que existe no catálogo (vira dado do cliente/da Domínia/da proposta);
 *  - `parametro`: `{{param_…}}` — a pessoa informa ao gerar o documento;
 *  - `desconhecida`: `{{chave}}` que não existe (sairia escrita assim no documento; o salvamento recusa);
 *  - `pendente`: `[preencher: …]` — dado manual que bloqueia o envio até ser resolvido.
 */
export type TagKind = 'variavel' | 'parametro' | 'desconhecida' | 'pendente'

export interface TextPiece {
  readonly text: string
  /** null = texto comum. */
  readonly kind: TagKind | null
}

const TAG = /\{\{\s*([a-z0-9_]+)\s*\}\}|\[preencher: [^\]]+\]/gi

function kindOf(key: string, labels: ReadonlyMap<string, string>, paramKeys: ReadonlySet<string>): TagKind {
  if (!labels.has(key)) return 'desconhecida'
  return paramKeys.has(key) ? 'parametro' : 'variavel'
}

const catalogLabels = (catalog: readonly VariableDef[]) => new Map(catalog.map((v) => [v.key, v.label]))
const keysOf = (params: readonly ParamDef[]) => new Set(params.map((p) => p.key))

/**
 * Divide o texto em pedaços (comuns e marcações). Juntar os pedaços devolve o texto idêntico, caractere a
 * caractere — é o que permite desenhar o destaque por trás do campo de edição sem desalinhar.
 */
export function splitTags(
  text: string,
  catalog: readonly VariableDef[],
  params: readonly ParamDef[] = [],
): TextPiece[] {
  const labels = catalogLabels(catalog)
  const paramKeys = keysOf(params)
  const pieces: TextPiece[] = []
  let last = 0
  for (const match of text.matchAll(TAG)) {
    const start = match.index ?? 0
    if (start > last) pieces.push({ text: text.slice(last, start), kind: null })
    const key = match[1]?.toLowerCase()
    pieces.push({ text: match[0], kind: key ? kindOf(key, labels, paramKeys) : 'pendente' })
    last = start + match[0].length
  }
  if (last < text.length) pieces.push({ text: text.slice(last), kind: null })
  return pieces
}

/** Uma marcação usada no texto, com quantas vezes aparece. */
export interface TagUse {
  /** `cliente_nome` (variável) ou o texto inteiro de um `[preencher: …]`. */
  readonly key: string
  readonly kind: TagKind
  readonly count: number
  /** Descrição do catálogo (vazia para desconhecida e pendente). */
  readonly label: string
}

const KIND_ORDER: readonly TagKind[] = ['desconhecida', 'pendente', 'parametro', 'variavel']

/** Marcações do texto, sem repetição: as com problema primeiro, depois por nome. */
export function tagUses(
  text: string,
  catalog: readonly VariableDef[],
  params: readonly ParamDef[] = [],
): TagUse[] {
  const labels = catalogLabels(catalog)
  const counts = new Map<string, TagUse>()
  for (const piece of splitTags(text, catalog, params)) {
    if (!piece.kind) continue
    const key = piece.kind === 'pendente' ? piece.text : piece.text.replace(/[{}\s]/g, '').toLowerCase()
    const known = counts.get(key)
    counts.set(
      key,
      known
        ? { ...known, count: known.count + 1 }
        : { key, kind: piece.kind, count: 1, label: labels.get(key) ?? '' },
    )
  }
  return [...counts.values()].sort(
    (a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind) || a.key.localeCompare(b.key),
  )
}
