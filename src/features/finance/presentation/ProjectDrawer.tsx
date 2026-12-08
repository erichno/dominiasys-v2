import { useMemo, useState } from 'react'
import { brl, dateBr, type FinData, type FinEntry } from '../domain/finance'
import {
  MAX_PROJECTION,
  PROJECTION_STEPS,
  clampCount,
  defaultProjectionCount,
  planProjection,
} from '../domain/projection'
import { useFinance } from './finance-context'
import { Drawer, Field, type Notify } from './shared'
import { useRun } from './use-run'

/**
 * Projetar um lançamento nos próximos meses: contrato em parcelas, conta fixa (luz) ou renovação anual.
 * As cópias nascem "a receber"/"programado" e entram na visão do mês, no Balanço e nas metas como o previsto.
 */
export function ProjectDrawer({
  data,
  entry,
  notify,
  reload,
  onClose,
}: {
  data: FinData
  entry: FinEntry
  notify: Notify
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const { busy, run } = useRun(notify, reload)
  const isIn = entry.kind === 'entrada'
  const alreadyNumbered = !!entry.installments_total && entry.installments_total > 1
  const [every, setEvery] = useState(1)
  const [count, setCount] = useState(String(defaultProjectionCount(entry, 1)))
  const [numbered, setNumbered] = useState(alreadyNumbered)

  const n = clampCount(Number(count))
  const countOk = Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= MAX_PROJECTION
  const plan = useMemo(
    () => planProjection(entry, data.entries, { everyMonths: every, count: n, numbered }),
    [entry, data.entries, every, n, numbered],
  )
  const total = plan.rows.reduce((a, r) => a + r.amount_cents, 0)

  function pickEvery(months: number) {
    setEvery(months)
    // Quem ainda não escolheu a quantidade vê a sugestão acompanhar o intervalo (12 meses = 12x, ano a ano = 1x).
    if (!alreadyNumbered) setCount(String(months === 12 ? 1 : Math.round(12 / months)))
  }

  async function submit() {
    if (!countOk || !plan.rows.length) return
    const ok = await run(
      async () => {
        await fin.createEntries(plan.rows)
        if (plan.renumbered) await fin.saveEntry(plan.renumbered)
      },
      `${plan.rows.length} ${plan.rows.length === 1 ? 'lançamento projetado' : 'lançamentos projetados'}.`,
    )
    if (ok) onClose()
  }

  return (
    <Drawer
      title="Projetar lançamento"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={submit}
            disabled={busy || !countOk || !plan.rows.length}
          >
            {busy ? 'Projetando…' : `Projetar ${plan.rows.length || ''}`.trim()}
          </button>
        </>
      }
    >
      <p className="af-note">
        Copia <b>{entry.description}</b> ({brl(entry.amount_cents)}, {dateBr(entry.entry_date)}) para as datas
        seguintes. O original não muda de valor nem de data.
      </p>
      <Field label="Repetir">
        <select value={every} onChange={(e) => pickEvery(Number(e.target.value))}>
          {PROJECTION_STEPS.map((s) => (
            <option key={s.months} value={s.months}>
              {s.label}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="Quantas vezes"
        error={countOk ? null : `Use um número de 1 a ${MAX_PROJECTION}.`}
        hint={
          alreadyNumbered
            ? `Faltam ${entry.installments_total! - (entry.installment_no ?? 1)} parcelas deste contrato.`
            : undefined
        }
      >
        <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
      </Field>
      {!entry.personal && (
        <label className="af-checkbox-row">
          <input type="checkbox" checked={numbered} onChange={(e) => setNumbered(e.target.checked)} />
          <span>
            Numerar como parcelas
            {isIn
              ? ' (contrato fechado em vezes: o original vira a parcela atual e as cópias não contam como venda nova)'
              : ''}
          </span>
        </label>
      )}
      {plan.renumbered && (
        <p className="af-note">
          O lançamento original passa a se chamar <b>{plan.renumbered.description}</b>.
        </p>
      )}
      {plan.skipped.length > 0 && (
        <p className="form-alert form-alert--warn" role="status">
          {plan.skipped.length === 1
            ? `${dateBr(plan.skipped[0]!.entry_date)} já tem este lançamento no mês e não será repetido.`
            : `${plan.skipped.length} meses já têm este lançamento e não serão repetidos.`}
        </p>
      )}
      <div className="fin-pick" aria-label="Prévia das datas">
        {plan.rows.map((r) => (
          <div key={r.entry_date} className="fin-pick-row fin-proj-row">
            <span>{dateBr(r.entry_date)}</span>
            <span className="fin-proj-desc">{r.description}</span>
            <b>{brl(r.amount_cents)}</b>
          </div>
        ))}
      </div>
      {plan.rows.length > 0 && (
        <p className="af-note">
          Total {isIn ? 'a receber' : 'a pagar'} projetado: <b>{brl(total)}</b>
        </p>
      )}
    </Drawer>
  )
}
