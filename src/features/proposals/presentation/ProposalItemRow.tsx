import { rowTotal, type ItemInput } from './item-inputs'
import {
  BILLING_LABELS,
  BILLING_UNIT_LABELS,
  BILLINGS,
  BUSINESS_LINE_LABELS,
  BUSINESS_LINES,
  type Billing,
  type BusinessLine,
} from '../domain/proposal'
import { formatCents } from '@/shared/kernel/money'
import { Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Um item da proposta (linha de negócio, cobrança, nome, quantidade, valor, descrição). */
export function ProposalItemRow({
  index,
  row,
  onChange,
  onRemove,
}: {
  index: number
  row: ItemInput
  onChange: (patch: Partial<ItemInput>) => void
  onRemove: () => void
}) {
  return (
    <li className="pr-item">
      <div className="pr-item__head">
        <strong>Item {index + 1}</strong>
        <span className="pr-item__total">{formatCents(rowTotal(row))}</span>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover item ${index + 1}`}>
          Remover
        </Button>
      </div>
      <div className="ds-form-grid">
        <SelectField
          label={`Linha de negócio (item ${index + 1})`}
          value={row.line}
          onChange={(event) => onChange({ line: event.target.value as BusinessLine })}
        >
          {BUSINESS_LINES.map((line) => (
            <option key={line} value={line}>
              {BUSINESS_LINE_LABELS[line]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label={`Cobrança (item ${index + 1})`}
          value={row.billing}
          onChange={(event) => onChange({ billing: event.target.value as Billing })}
        >
          {BILLINGS.map((billing) => (
            <option key={billing} value={billing}>
              {BILLING_LABELS[billing]}
            </option>
          ))}
        </SelectField>
        <div className="ds-form-grid__wide">
          <TextField
            label={`Nome do item ${index + 1}`}
            value={row.title}
            maxLength={160}
            placeholder="Ex.: Desenvolvimento do portal"
            onChange={(event) => onChange({ title: event.target.value })}
          />
        </div>
        <TextField
          label={`Quantidade (item ${index + 1})`}
          value={row.quantity}
          inputMode="decimal"
          hint={BILLING_UNIT_LABELS[row.billing]}
          onChange={(event) => onChange({ quantity: event.target.value })}
        />
        <TextField
          label={`Valor unitário (item ${index + 1})`}
          value={row.unitPrice}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(event) => onChange({ unitPrice: event.target.value })}
        />
        <div className="ds-form-grid__wide">
          <label className="ds-check">
            <input
              type="checkbox"
              checked={row.alternative}
              aria-label={`Plano alternativo (item ${index + 1})`}
              onChange={(event) => onChange({ alternative: event.target.checked })}
            />
            Plano alternativo — o cliente escolhe um entre os alternativos (não entra na soma até a escolha)
          </label>
        </div>
        <div className="ds-form-grid__wide">
          <TextAreaField
            label={`Descrição do item ${index + 1} (opcional)`}
            value={row.description}
            rows={row.alternative ? 6 : 2}
            maxLength={2000}
            hint={
              row.alternative
                ? 'Aceita “- ” para listas e **negrito**. Ex.: “Indicado para: …” e “Inclui:” seguido dos itens.'
                : undefined
            }
            onChange={(event) => onChange({ description: event.target.value })}
          />
        </div>
      </div>
    </li>
  )
}
