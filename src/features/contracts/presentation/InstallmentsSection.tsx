import type { Installment } from '../domain/schedule'
import { formatCents, formatIsoDate } from '@/shared/kernel/money'
import { TextField } from '@/shared/ui'

/** Pagamento parcelado: quantidade, primeiro vencimento e a prévia do cronograma. */
export function InstallmentsSection({
  installments,
  onInstallmentsChange,
  firstDueOn,
  onFirstDueOnChange,
  preview,
}: {
  installments: string
  onInstallmentsChange: (value: string) => void
  firstDueOn: string
  onFirstDueOnChange: (value: string) => void
  preview: readonly Installment[]
}) {
  return (
    <section className="ct-section" aria-label="Parcelas">
      <h3 className="ct-subtitle">Pagamento parcelado</h3>
      <div className="ds-form-grid">
        <TextField
          label="Quantidade de parcelas"
          type="number"
          min={1}
          max={120}
          value={installments}
          onChange={(e) => onInstallmentsChange(e.target.value)}
        />
        <TextField
          label="Primeiro vencimento"
          type="date"
          value={firstDueOn}
          onChange={(e) => onFirstDueOnChange(e.target.value)}
        />
      </div>
      {preview.length > 0 && (
        <ol className="ct-schedule" aria-label="Cronograma de parcelas">
          {preview.map((item) => (
            <li key={item.number}>
              {formatIsoDate(item.dueOn)} — {formatCents(item.cents)}
            </li>
          ))}
        </ol>
      )}
      <p className="ds-muted">As parcelas dividem o valor total da proposta em meses consecutivos.</p>
    </section>
  )
}
