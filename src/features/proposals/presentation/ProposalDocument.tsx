import { groupByLine, itemTotalCents, proposalTotals } from '../domain/pricing'
import { BILLING_LABELS, BUSINESS_LINE_LABELS, formatProposalNumber, type Proposal } from '../domain/proposal'
import { formatCents, formatIsoDate } from '@/shared/kernel/money'
import { Paper } from '@/shared/ui'

/** A proposta como documento: o que o cliente recebe (e o que se imprime ou salva em PDF). */
export function ProposalDocument({ proposal, clientName }: { proposal: Proposal; clientName: string }) {
  const totals = proposalTotals(proposal.items, proposal.discountCents)
  return (
    <Paper className="pr-doc" aria-label={`Proposta ${formatProposalNumber(proposal.number)}`}>
      <header className="pr-doc__head">
        <p className="ds-paper-muted">Proposta comercial · {formatProposalNumber(proposal.number)}</p>
        <h1>{proposal.title}</h1>
        <p>
          <strong>Para:</strong> {clientName}
        </p>
        {proposal.validUntil && (
          <p className="ds-paper-muted">Válida até {formatIsoDate(proposal.validUntil)}</p>
        )}
      </header>

      {proposal.summary && (
        <section>
          <h2>Escopo</h2>
          <p className="pr-doc__text">{proposal.summary}</p>
        </section>
      )}

      <section>
        <h2>Investimento</h2>
        {groupByLine(proposal.items).map((group) => (
          <div key={group.line} className="pr-doc__group">
            <h3>{BUSINESS_LINE_LABELS[group.line]}</h3>
            <table className="pr-doc__table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Cobrança</th>
                  <th>Qtd.</th>
                  <th>Unitário</th>
                  <th>Total</th>
                </tr>
              </thead>
              <tbody>
                {group.items.map((item, index) => (
                  <tr key={index}>
                    <td data-label="Item">
                      {item.title}
                      {item.description && (
                        <div className="ds-paper-muted pr-doc__text">{item.description}</div>
                      )}
                    </td>
                    <td data-label="Cobrança">{BILLING_LABELS[item.billing]}</td>
                    <td data-label="Qtd.">{String(item.quantity).replace('.', ',')}</td>
                    <td data-label="Unitário">{formatCents(item.unitCents)}</td>
                    <td data-label="Total">{formatCents(itemTotalCents(item))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
        <dl className="pr-doc__totals">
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
          <div className="pr-doc__grand">
            <dt>Total inicial</dt>
            <dd>{formatCents(totals.totalCents)}</dd>
          </div>
          {totals.monthlyCents > 0 && (
            <div className="pr-doc__grand">
              <dt>Recorrente</dt>
              <dd>{formatCents(totals.monthlyCents)}/mês</dd>
            </div>
          )}
        </dl>
      </section>

      {proposal.deliveryNotes && (
        <section>
          <h2>Prazo de entrega</h2>
          <p className="pr-doc__text">{proposal.deliveryNotes}</p>
        </section>
      )}
      {proposal.paymentTerms && (
        <section>
          <h2>Condições de pagamento</h2>
          <p className="pr-doc__text">{proposal.paymentTerms}</p>
        </section>
      )}
      <footer className="ds-paper-muted">Domínia Tecnologia</footer>
    </Paper>
  )
}
