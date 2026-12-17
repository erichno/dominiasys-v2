import { stepTotalCents } from '../domain/pricing'
import { BILLING_LABELS, type ProposalItem } from '../domain/proposal'
import { formatCents } from '@/shared/kernel/money'
import { RichText } from '@/shared/ui'

/** Uma linha por etapa: nome com a explicação, cobrança, quantidade, valor unitário e total. */
export function StepRows({ item }: { item: ProposalItem }) {
  return (
    <>
      {item.steps.map((step, index) => (
        <tr key={index} className="pr-doc__step">
          <td>
            {step.title}
            {step.description && (
              <div className="ds-paper-muted">
                <RichText text={step.description} headingLevel={3} />
              </div>
            )}
          </td>
          <td data-label="Cobrança">{BILLING_LABELS[step.billing]}</td>
          <td data-label="Qtd.">{String(step.quantity).replace('.', ',')}</td>
          <td data-label="Unitário">{formatCents(step.unitCents)}</td>
          <td data-label="Total">{formatCents(stepTotalCents(step))}</td>
        </tr>
      ))}
    </>
  )
}

/** Etapas de um plano, em tabela própria. */
export function StepsTable({ item }: { item: ProposalItem }) {
  return (
    <table className="pr-doc__table pr-doc__steps" aria-label={`Etapas de ${item.title}`}>
      <thead>
        <tr>
          <th>Etapa</th>
          <th>Cobrança</th>
          <th>Qtd.</th>
          <th>Unitário</th>
          <th>Total</th>
        </tr>
      </thead>
      <tbody>
        <StepRows item={item} />
      </tbody>
    </table>
  )
}
