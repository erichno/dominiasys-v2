import type { ProposalTotals } from '../domain/pricing'
import { formatCents } from '@/shared/kernel/money'

/** Resumo de valores (inicial, desconto, total e recorrente) mostrado no fim do editor. */
export function ProposalTotalsSummary({ totals }: { totals: ProposalTotals }) {
  return (
    <dl className="pr-totals" aria-label="Resumo de valores">
      <div>
        <dt>Valor inicial</dt>
        <dd>{formatCents(totals.upfrontCents)}</dd>
      </div>
      {totals.discountCents > 0 && (
        <div>
          <dt>Desconto</dt>
          <dd>− {formatCents(totals.discountCents)}</dd>
        </div>
      )}
      <div className="pr-totals__total">
        <dt>Total inicial</dt>
        <dd>{formatCents(totals.totalCents)}</dd>
      </div>
      {totals.monthlyCents > 0 && (
        <div>
          <dt>Recorrente</dt>
          <dd>{formatCents(totals.monthlyCents)}/mês</dd>
        </div>
      )}
    </dl>
  )
}
