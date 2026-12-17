import { useState } from 'react'
import { ProposalStepRow } from './ProposalStepRow'
import { blankStep, rowLabel, stepRowTotal, type ItemInput, type StepInput } from './item-inputs'
import {
  BILLING_LABELS,
  BILLING_UNIT_LABELS,
  BILLINGS,
  BUSINESS_LINE_LABELS,
  BUSINESS_LINES,
  MAX_ITEM_DESCRIPTION,
  MAX_STEPS_PER_ITEM,
  type Billing,
  type BusinessLine,
} from '../domain/proposal'
import { formatCents } from '@/shared/kernel/money'
import { Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Um item da proposta (linha de negócio, cobrança, nome, quantidade, valor, descrição e etapas). */
export function ProposalItemRow({
  index,
  count,
  row,
  onChange,
  onMove,
  onDuplicate,
  onRemove,
}: {
  index: number
  count: number
  row: ItemInput
  onChange: (patch: Partial<ItemInput>) => void
  onMove: (delta: -1 | 1) => void
  onDuplicate: () => void
  onRemove: () => void
}) {
  const [open, setOpen] = useState(true)
  const hasSteps = row.steps.length > 0

  const patchStep = (key: number, patch: Partial<StepInput>) =>
    onChange({ steps: row.steps.map((step) => (step.key === key ? { ...step, ...patch } : step)) })
  const moveStep = (from: number, delta: -1 | 1) => {
    const to = from + delta
    if (to < 0 || to >= row.steps.length) return
    const next = [...row.steps]
    const [moved] = next.splice(from, 1)
    if (moved) next.splice(to, 0, moved)
    onChange({ steps: next })
  }

  return (
    <li className="pr-item">
      <div className="pr-item__head">
        <strong>Item {index + 1}</strong>
        {!open && (
          <span className="pr-item__summary">
            {row.title.trim() || 'Sem nome'}
            {hasSteps && ` · ${row.steps.length} ${row.steps.length === 1 ? 'etapa' : 'etapas'}`}
            {row.alternative && ' · plano alternativo'}
          </span>
        )}
        <span className="pr-item__total">{rowLabel(row)}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOpen((current) => !current)}
          aria-expanded={open}
          aria-label={`${open ? 'Recolher' : 'Expandir'} item ${index + 1}`}
        >
          {open ? 'Recolher' : 'Expandir'}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(-1)}
          disabled={index === 0}
          aria-label={`Subir item ${index + 1}`}
        >
          ↑
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onMove(1)}
          disabled={index === count - 1}
          aria-label={`Descer item ${index + 1}`}
        >
          ↓
        </Button>
        <Button variant="ghost" size="sm" onClick={onDuplicate} aria-label={`Duplicar item ${index + 1}`}>
          Duplicar
        </Button>
        <Button variant="ghost" size="sm" onClick={onRemove} aria-label={`Remover item ${index + 1}`}>
          Remover
        </Button>
      </div>
      {open && (
        <>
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
            {hasSteps ? (
              <p className="pr-item__note ds-muted">
                O valor deste item é a soma das etapas abaixo (cada etapa tem a sua cobrança).
              </p>
            ) : (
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
            )}
            <div className="ds-form-grid__wide">
              <TextField
                label={`Nome do item ${index + 1}`}
                value={row.title}
                maxLength={160}
                placeholder="Ex.: Desenvolvimento do portal"
                onChange={(event) => onChange({ title: event.target.value })}
              />
            </div>
            {!hasSteps && (
              <>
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
              </>
            )}
            <div className="ds-form-grid__wide">
              <label className="ds-check">
                <input
                  type="checkbox"
                  checked={row.alternative}
                  aria-label={`Plano alternativo (item ${index + 1})`}
                  onChange={(event) => onChange({ alternative: event.target.checked })}
                />
                Plano alternativo — o cliente escolhe um entre os alternativos (não entra na soma até a
                escolha)
              </label>
            </div>
            <div className="ds-form-grid__wide">
              <TextAreaField
                label={`Descrição do item ${index + 1} (opcional)`}
                value={row.description}
                rows={row.alternative ? 6 : 2}
                maxLength={MAX_ITEM_DESCRIPTION}
                hint={
                  row.alternative
                    ? 'Aceita “- ” para listas e **negrito**. Ex.: “Indicado para: …” e “Inclui:” seguido dos itens.'
                    : undefined
                }
                onChange={(event) => onChange({ description: event.target.value })}
              />
            </div>
          </div>

          <section className="pr-steps" aria-label={`Etapas do item ${index + 1}`}>
            <div className="pr-steps__head">
              <h3>Etapas{hasSteps ? ` (${row.steps.length})` : ''}</h3>
              {hasSteps && (
                <span className="pr-steps__sum">
                  Soma das etapas: <strong>{rowLabel(row)}</strong>
                </span>
              )}
            </div>
            {!hasSteps && (
              <p className="ds-muted">
                Para um escopo maior, divida o item em etapas, cada uma com a sua explicação e cotação (por
                exemplo, horas × valor da hora). O valor do item passa a ser a soma delas.
              </p>
            )}
            {hasSteps && (
              <ol className="pr-steps__list">
                {row.steps.map((step, stepIndex) => (
                  <ProposalStepRow
                    key={step.key}
                    itemIndex={index}
                    index={stepIndex}
                    count={row.steps.length}
                    step={step}
                    total={formatCents(stepRowTotal(step))}
                    onChange={(patch) => patchStep(step.key, patch)}
                    onMove={(delta) => moveStep(stepIndex, delta)}
                    onRemove={() => onChange({ steps: row.steps.filter((s) => s.key !== step.key) })}
                  />
                ))}
              </ol>
            )}
            <div>
              <Button
                variant="secondary"
                size="sm"
                disabled={row.steps.length >= MAX_STEPS_PER_ITEM}
                aria-label={`Adicionar etapa ao item ${index + 1}`}
                onClick={() => onChange({ steps: [...row.steps, blankStep()] })}
              >
                Adicionar etapa
              </Button>
            </div>
          </section>
        </>
      )}
    </li>
  )
}
