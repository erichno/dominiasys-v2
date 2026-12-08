import { useMemo, useState } from 'react'
import { brl, dateBr, type FinData, type FinEntry } from '../domain/finance'
import { MAX_PROJECTION, clampCount, planProjection } from '../domain/projection'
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
  const [every, setEvery] = useState('1')
  const [count, setCountState] = useState('12')
  const [countTouched, setCountTouched] = useState(false)
  const setCount = (v: string) => (setCountState(v), setCountTouched(true))

  const everyOk = Number.isInteger(Number(every)) && Number(every) >= 1 && Number(every) <= 120
  const countOk = Number.isInteger(Number(count)) && Number(count) >= 1 && Number(count) <= MAX_PROJECTION
  const plan = useMemo(
    () =>
      planProjection(entry, data.entries, {
        everyMonths: everyOk ? Number(every) : 1,
        count: countOk ? clampCount(Number(count)) : 1,
      }),
    [entry, data.entries, every, count, everyOk, countOk],
  )
  const total = plan.rows.reduce((a, r) => a + r.amount_cents, 0)
  const valid = everyOk && countOk && plan.rows.length > 0

  function changeEvery(value: string) {
    setEvery(value)
    // Sugestão de quantidade acompanha o intervalo (todo mês = 12x, trimestral = 4x, anual = 1x), até a pessoa mexer nela.
    const m = Number(value)
    if (!countTouched && Number.isInteger(m) && m >= 1) setCountState(String(Math.max(1, Math.round(12 / m))))
  }

  async function submit() {
    if (!valid) return
    const ok = await run(
      () => fin.createEntries(plan.rows),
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
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy || !valid}>
            {busy ? 'Projetando…' : `Projetar ${plan.rows.length || ''}`.trim()}
          </button>
        </>
      }
    >
      <p className="af-note">
        Copia <b>{entry.description}</b> ({brl(entry.amount_cents)}, {dateBr(entry.entry_date)}) para as datas
        seguintes. O original não muda de valor nem de data.
      </p>
      <Field
        label="Repetir a cada (meses)"
        error={everyOk ? null : 'Use um número de 1 a 120.'}
        hint="1 = todo mês · 3 = trimestre · 6 = semestre · 12 = todo ano"
      >
        <input inputMode="numeric" value={every} onChange={(e) => changeEvery(e.target.value)} />
      </Field>
      <Field
        label="Quantas vezes"
        error={countOk ? null : `Use um número de 1 a ${MAX_PROJECTION}.`}
        hint="Para um único lançamento daqui a 6 meses: repetir a cada 6, 1 vez."
      >
        <input inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />
      </Field>
      <p className="af-note">
        Para dividir um valor em parcelas numeradas (1/5, 2/5…), use os campos de parcela ao editar o
        lançamento.
      </p>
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
