// Posição fracionária: ao mover um item calcula-se um número ENTRE os vizinhos, sem reindexar os outros
// (um contador inteiro duplicaria depois de algumas movimentações). Em uso normal (dezenas de itens por
// lista) a precisão do ponto flutuante não chega a ser um problema.

const GAP = 1024

/** Posição de um item novo no fim da lista. */
export function positionAtEnd(items: readonly { readonly position: number }[]): number {
  return items.length === 0 ? GAP : Math.max(...items.map((item) => item.position)) + GAP
}

/** Posição entre `before` e `after` (qualquer um pode faltar: início/fim da lista). */
export function positionBetween(before: number | null, after: number | null): number {
  if (before === null && after === null) return GAP
  if (before === null) return (after as number) / 2
  if (after === null) return before + GAP
  return (before + after) / 2
}
