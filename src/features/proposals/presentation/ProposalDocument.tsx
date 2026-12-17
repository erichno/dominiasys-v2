import { Fragment } from 'react'
import { investmentLabel } from './investment'
import { StepRows, StepsTable } from './ProposalSteps'
import { groupByLine, itemTotalCents, proposalTotals, splitPlans } from '../domain/pricing'
import { BILLING_LABELS, BUSINESS_LINE_LABELS, formatProposalNumber, type Proposal } from '../domain/proposal'
import { formatCents, formatIsoDate, longDate } from '@/shared/kernel/money'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import { formatAddress } from '@/shared/kernel/party-values'
import { Badge, Paper, RichText } from '@/shared/ui'

const pad = (n: number) => String(n).padStart(2, '0')

/** Capa, seções numeradas e planos: o que o cliente recebe (e o que se imprime ou salva em PDF). */
export function ProposalDocument({
  proposal,
  clientName,
  company,
}: {
  proposal: Proposal
  clientName: string
  /** Dados da Domínia para a capa e o rodapé; sem eles, só o nome da marca. */
  company: CompanySnapshot | null
}) {
  const totals = proposalTotals(proposal.items, proposal.discountCents, proposal.chosenPosition)
  const { fixed, plans } = splitPlans(proposal.items)
  const fixedItems = fixed.map((entry) => entry.item)
  const chosen = proposal.chosenPosition === null ? null : proposal.items[proposal.chosenPosition]
  const date = (proposal.sentAt ?? proposal.createdAt).slice(0, 10)

  // Numeração contínua das seções: Objetivo, Planos/Investimento e os títulos do texto da proposta.
  const hasObjective = proposal.summary !== ''
  const hasPlans = plans.length > 0
  const hasInvestment = fixedItems.length > 0
  const objective = hasObjective ? pad(1) : null
  const plansNumber = hasPlans ? pad(Number(hasObjective) + 1) : null
  const investmentNumber = hasInvestment ? pad(Number(hasObjective) + Number(hasPlans) + 1) : null
  const section = Number(hasObjective) + Number(hasPlans) + Number(hasInvestment)

  return (
    <Paper className="pr-doc" aria-label={`Proposta ${formatProposalNumber(proposal.number)}`}>
      <header className="pr-cover">
        <p className="pr-cover__kicker">
          {formatProposalNumber(proposal.number)} · {formatIsoDate(date)}
        </p>
        <h1>{proposal.title}</h1>
        <dl className="pr-cover__meta">
          <div>
            <dt>Para</dt>
            <dd>{clientName}</dd>
          </div>
          <div>
            <dt>Data</dt>
            <dd>{longDate(date)}</dd>
          </div>
          <div>
            <dt>Proponente</dt>
            <dd>{company?.legalName || 'Domínia'}</dd>
          </div>
          {proposal.validUntil && (
            <div>
              <dt>Válida até</dt>
              <dd>{formatIsoDate(proposal.validUntil)}</dd>
            </div>
          )}
        </dl>
      </header>

      {proposal.summary && (
        <section>
          <h2 className="pr-doc__section">
            <span className="ds-rich__number">{objective}</span>Objetivo
          </h2>
          <RichText text={proposal.summary} />
        </section>
      )}

      {plans.length > 0 && (
        <section>
          <h2 className="pr-doc__section">
            <span className="ds-rich__number">{plansNumber}</span>
            {plans.length > 1 ? 'Planos' : 'Plano'}
          </h2>
          {plans.length > 1 && <p className="ds-paper-muted">O cliente escolhe um dos planos abaixo.</p>}
          <table className="pr-doc__table pr-doc__plans" aria-label="Resumo dos planos">
            <thead>
              <tr>
                <th>Plano</th>
                <th>Investimento</th>
              </tr>
            </thead>
            <tbody>
              {plans.map(({ item, index }) => (
                <tr key={index} className={index === proposal.chosenPosition ? 'pr-doc__chosen' : undefined}>
                  <td>{item.title}</td>
                  <td data-label="Investimento">{investmentLabel(item)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {plans.map(({ item, index }) => (
            <article key={index} className="pr-plan">
              <h3>
                {item.title}
                {index === proposal.chosenPosition && (
                  <>
                    {' '}
                    <Badge tone="success">Plano escolhido</Badge>
                  </>
                )}
              </h3>
              <p className="pr-plan__price">Investimento: {investmentLabel(item)}</p>
              {item.description && <RichText text={item.description} headingLevel={3} />}
              {item.steps.length > 0 && <StepsTable item={item} />}
            </article>
          ))}
        </section>
      )}

      {fixedItems.length > 0 && (
        <section>
          <h2 className="pr-doc__section">
            <span className="ds-rich__number">{investmentNumber}</span>Investimento
          </h2>
          {groupByLine(fixedItems).map((group) => (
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
                  {group.items.map((item, index) =>
                    item.steps.length > 0 ? (
                      <Fragment key={index}>
                        <tr className="pr-doc__item-head">
                          <td colSpan={4}>
                            {item.title}
                            {item.description && (
                              <div className="ds-paper-muted">
                                <RichText text={item.description} headingLevel={3} />
                              </div>
                            )}
                          </td>
                          <td data-label="Total">{investmentLabel(item)}</td>
                        </tr>
                        <StepRows item={item} />
                      </Fragment>
                    ) : (
                      <tr key={index}>
                        <td>
                          {item.title}
                          {item.description && (
                            <div className="ds-paper-muted">
                              <RichText text={item.description} headingLevel={3} />
                            </div>
                          )}
                        </td>
                        <td data-label="Cobrança">{BILLING_LABELS[item.billing]}</td>
                        <td data-label="Qtd.">{String(item.quantity).replace('.', ',')}</td>
                        <td data-label="Unitário">{formatCents(item.unitCents)}</td>
                        <td data-label="Total">{formatCents(itemTotalCents(item))}</td>
                      </tr>
                    ),
                  )}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}

      {(fixedItems.length > 0 || chosen) && (
        <dl className="pr-doc__totals">
          {fixedItems.length > 0 && (
            <>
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
            </>
          )}
          {totals.monthlyCents > 0 && (
            <div className="pr-doc__grand">
              <dt>{chosen ? `Plano escolhido (${chosen.title})` : 'Recorrente'}</dt>
              <dd>{formatCents(totals.monthlyCents)}/mês</dd>
            </div>
          )}
        </dl>
      )}

      {proposal.deliveryNotes && (
        <section>
          <h2 className="pr-doc__section">Prazo de entrega</h2>
          <p className="ds-rich__text">{proposal.deliveryNotes}</p>
        </section>
      )}
      {proposal.paymentTerms && (
        <section>
          <h2 className="pr-doc__section">Condições de pagamento</h2>
          <p className="ds-rich__text">{proposal.paymentTerms}</p>
        </section>
      )}

      {proposal.body && <RichText text={proposal.body} numbered startNumber={section + 1} />}

      <footer className="pr-foot">
        <strong>{company?.legalName || 'Domínia'}</strong>
        {company && formatAddress(company) && <span>{formatAddress(company)}</span>}
        {company && (company.phone || company.email) && (
          <span>{[company.phone, company.email].filter(Boolean).join(' · ')}</span>
        )}
      </footer>
    </Paper>
  )
}
