/** Pedaço de texto de uma página, já com a posição (pontos do PDF; a origem é o canto inferior esquerdo). */
export interface TextItem {
  readonly text: string
  readonly x: number
  readonly y: number
  readonly width: number
  readonly height: number
}

/**
 * Reconstrói as linhas de uma página a partir dos pedaços de texto: junta o que está na mesma altura, da
 * esquerda para a direita, e separa parágrafos por uma linha em branco quando há um vão vertical maior que o
 * normal. Um PDF não guarda "linhas" — só pedaços posicionados — então a ordem de leitura se refaz aqui.
 */
export function assembleLines(items: readonly TextItem[]): string {
  const pieces = items.filter((item) => item.text.trim() !== '')
  if (pieces.length === 0) return ''
  const ordered = [...pieces].sort((a, b) => b.y - a.y || a.x - b.x)

  const rows: { y: number; height: number; items: TextItem[] }[] = []
  for (const item of ordered) {
    const row = rows[rows.length - 1]
    const tolerance = Math.max(item.height, row?.height ?? 0) * 0.5
    if (row && Math.abs(row.y - item.y) <= tolerance) {
      row.items.push(item)
      row.height = Math.max(row.height, item.height)
    } else rows.push({ y: item.y, height: item.height, items: [item] })
  }

  const lines = rows.map((row) => {
    const sorted = [...row.items].sort((a, b) => a.x - b.x)
    let line = ''
    let end = 0
    for (const item of sorted) {
      const gap = item.x - end
      const needsSpace = line !== '' && gap > row.height * 0.15 && !/\s$/.test(line) && !/^\s/.test(item.text)
      line += (needsSpace ? ' ' : '') + item.text
      end = item.x + item.width
    }
    return { text: line.replace(/\s+/g, ' ').trim(), y: row.y, height: row.height }
  })

  let out = ''
  let previous: (typeof lines)[number] | null = null
  for (const line of lines) {
    if (line.text === '') continue
    if (previous) {
      const spacing = previous.y - line.y
      out += spacing > Math.max(previous.height, line.height) * 1.9 ? '\n\n' : '\n'
    }
    out += line.text
    previous = line
  }
  return out
}

/** Junta as páginas, marcando onde cada uma começa (o prompt manda descartar o marcador). */
export function joinPages(pages: readonly string[]): string {
  return pages
    .map((page, index) => ({ page: page.trim(), number: index + 1 }))
    .filter(({ page }) => page !== '')
    .map(({ page, number }) => `----- página ${number} -----\n${page}`)
    .join('\n\n')
}
