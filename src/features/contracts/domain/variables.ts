/**
 * Variáveis dos modelos de contrato. No texto do modelo, `{{cliente_nome}}` vira o valor na hora de gerar o
 * contrato. Variável sem valor vira um marcador visível `[preencher: …]`, que bloqueia o envio até ser resolvido.
 */
export interface VariableDef {
  readonly key: string
  readonly label: string
  readonly group: string
}

export const VARIABLES: readonly VariableDef[] = [
  { key: 'cliente_nome', label: 'Nome do cliente', group: 'Cliente' },
  { key: 'cliente_documento', label: 'CNPJ/CPF do cliente', group: 'Cliente' },
  { key: 'cliente_tipo_documento', label: 'Tipo do documento (CNPJ ou CPF)', group: 'Cliente' },
  { key: 'cliente_email', label: 'E-mail do cliente', group: 'Cliente' },
  { key: 'cliente_telefone', label: 'Telefone do cliente', group: 'Cliente' },
  { key: 'cliente_cidade', label: 'Cidade/UF do cliente', group: 'Cliente' },
  { key: 'contato_nome', label: 'Contato principal', group: 'Cliente' },
  { key: 'contato_cargo', label: 'Cargo do contato', group: 'Cliente' },
  { key: 'contato_email', label: 'E-mail do contato', group: 'Cliente' },
  { key: 'proposta_numero', label: 'Número da proposta', group: 'Proposta' },
  { key: 'proposta_titulo', label: 'Título da proposta', group: 'Proposta' },
  { key: 'proposta_escopo', label: 'Escopo da proposta', group: 'Proposta' },
  { key: 'proposta_itens', label: 'Lista de itens e valores', group: 'Proposta' },
  { key: 'proposta_valor_inicial', label: 'Valor inicial (sem desconto)', group: 'Valores' },
  { key: 'proposta_desconto', label: 'Desconto', group: 'Valores' },
  { key: 'proposta_valor_total', label: 'Valor total inicial', group: 'Valores' },
  { key: 'proposta_valor_mensal', label: 'Valor mensal recorrente', group: 'Valores' },
  { key: 'proposta_prazo_entrega', label: 'Prazo de entrega', group: 'Proposta' },
  { key: 'proposta_condicoes_pagamento', label: 'Condições de pagamento', group: 'Valores' },
  { key: 'contrato_inicio', label: 'Início da vigência', group: 'Contrato' },
  { key: 'contrato_fim', label: 'Fim da vigência', group: 'Contrato' },
  { key: 'data_hoje', label: 'Data de hoje (dd/mm/aaaa)', group: 'Contrato' },
  { key: 'data_hoje_extenso', label: 'Data de hoje por extenso', group: 'Contrato' },
]

const LABEL_OF = new Map(VARIABLES.map((variable) => [variable.key, variable.label]))
export const isKnownVariable = (key: string): boolean => LABEL_OF.has(key)

const TOKEN = /\{\{\s*([a-z0-9_]+)\s*\}\}/gi

/** Chaves usadas no texto, sem repetição, na ordem em que aparecem. */
export function variablesIn(text: string): string[] {
  return [...new Set([...text.matchAll(TOKEN)].map((match) => (match[1] ?? '').toLowerCase()))]
}

/** Variáveis do texto que não existem no catálogo (provável erro de digitação). */
export const unknownVariables = (text: string): string[] =>
  variablesIn(text).filter((key) => !isKnownVariable(key))

export const placeholderFor = (key: string): string => `[preencher: ${LABEL_OF.get(key) ?? key}]`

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
): { text: string; unknown: string[] } {
  const unknown: string[] = []
  const text = body.replace(TOKEN, (token, rawKey: string) => {
    const key = rawKey.toLowerCase()
    if (!isKnownVariable(key)) {
      unknown.push(key)
      return token
    }
    const value = (values[key] ?? '').trim()
    return value === '' ? placeholderFor(key) : value
  })
  return { text, unknown: [...new Set(unknown)] }
}

export type Block =
  | { readonly type: 'heading'; readonly text: string }
  | { readonly type: 'paragraph'; readonly text: string }
  | { readonly type: 'list'; readonly items: readonly string[] }

/**
 * Texto do contrato → blocos para exibir. Sintaxe mínima: linha começando com `# ` é título de cláusula;
 * linhas com `- ` formam uma lista; o resto são parágrafos separados por linha em branco.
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
    else if (trimmed.startsWith('# ')) {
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
