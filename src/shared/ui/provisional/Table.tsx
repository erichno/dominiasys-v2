import { useLayoutEffect, useRef, type TableHTMLAttributes } from 'react'

interface TableProps extends TableHTMLAttributes<HTMLTableElement> {
  /**
   * No celular, cada linha vira um cartão com o nome da coluna ao lado do valor (padrão). Use `false`
   * só para tabelas que precisam manter a grade (ex.: muitas colunas numéricas lado a lado).
   */
  stack?: boolean
}

/** Copia o texto de cada <th> do cabeçalho para o `data-label` das células daquela coluna. */
function labelCells(table: HTMLTableElement) {
  const headers = [...table.querySelectorAll<HTMLTableCellElement>('thead th')].map((th) =>
    // Cabeçalho visualmente oculto (ex.: "Ações") não vira rótulo: a célula ocupa a linha toda.
    th.querySelector('.sr-only, .ds-muted') ? '' : (th.textContent ?? '').trim(),
  )
  for (const row of table.querySelectorAll<HTMLTableRowElement>('tbody tr')) {
    let column = 0
    for (const cell of row.cells) {
      const label = headers[column] ?? ''
      if (cell.dataset.label !== label) cell.dataset.label = label
      column += cell.colSpan || 1
    }
  }
}

export function Table({ className, stack = true, ...rest }: TableProps) {
  const ref = useRef<HTMLTableElement>(null)

  // As linhas chegam como filhos: toda mudança nelas re-renderiza a tabela e passa por aqui.
  useLayoutEffect(() => {
    if (stack && ref.current) labelCells(ref.current)
  })

  return (
    <div className="ds-table-wrap">
      <table
        ref={ref}
        {...rest}
        className={['ds-table', stack && 'ds-table--stack', className].filter(Boolean).join(' ')}
      />
    </div>
  )
}
