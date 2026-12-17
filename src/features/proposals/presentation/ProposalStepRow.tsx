import { type StepInput } from './item-inputs'
import { BILLING_LABELS, BILLING_UNIT_LABELS, BILLINGS, type Billing } from '../domain/proposal'
import { Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Uma etapa do item: nome, cobrança, quantidade, valor e a explicação do que está incluso. */
export function ProposalStepRow({
  itemIndex,
  index,
  count,
  step,
  total,
  onChange,
  onMove,
  onRemove,
}: {
  /** Posição do item (a partir de 0) e da etapa (a partir de 0): só para rotular os campos. */
  itemIndex: number
  index: number
  count: number
  step: StepInput
  /** Total da etapa já formatado ("R$ 3.000,00"). */
  total: string
  onChange: (patch: Partial<StepInput>) => void
  onMove: (delta: -1 | 1) => void
  onRemove: () => void
}) {
  const where = `etapa ${index + 1} do item ${itemIndex + 1}`
  return (
    <li className="pr-step">
      <div className="pr-step__head">
        <strong>Etapa {index + 1}</strong>
        <span className="pr-step__total">{total}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={`Subir ${where}`}
        >
          ↑
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          aria-label={`Descer ${where}`}
        >
          ↓
        </Button>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover ${where}`}>
          Remover
        </Button>
      </div>
      <div className="ds-form-grid">
        <div className="ds-form-grid__wide">
          <TextField
            label={`Nome da ${where}`}
            value={step.title}
            maxLength={160}
            placeholder="Ex.: Levantamento e desenho da solução"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </div>
        <SelectField
          label={`Cobrança da ${where}`}
          value={step.billing}
          onChange={(event) => onChange({ billing: event.target.value as Billing })}
        >
          {BILLINGS.map((billing) => (
            <option key={billing} value={billing}>
              {BILLING_LABELS[billing]}
            </option>
          ))}
        </SelectField>
        <TextField
          label={`Quantidade da ${where}`}
          value={step.quantity}
          inputMode="decimal"
          hint={BILLING_UNIT_LABELS[step.billing]}
          onChange={(event) => onChange({ quantity: event.target.value })}
        />
        <TextField
          label={`Valor unitário da ${where}`}
          value={step.unitPrice}
          inputMode="decimal"
          placeholder="0,00"
          hint={step.billing === 'hora' ? 'Valor da hora' : undefined}
          onChange={(event) => onChange({ unitPrice: event.target.value })}
        />
        <div className="ds-form-grid__wide">
          <TextAreaField
            label={`Explicação da ${where} (opcional)`}
            value={step.description}
            rows={4}
            maxLength={4000}
            hint="O que está incluso e o que o cliente recebe. Aceita “- ” para listas e **negrito**."
            onChange={(event) => onChange({ description: event.target.value })}
          />
        </div>
      </div>
    </li>
  )
}
