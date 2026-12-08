import { useMemo, useState } from 'react'
import {
  brl,
  entryMoves,
  moneyField,
  parseMoney,
  ruleLabel,
  suggestSplit,
  type FinData,
  type FinEntry,
} from '../domain/finance'
import { useRun } from './use-run'
import { Drawer, Field, type Notify } from './shared'
import { useFinance } from './finance-context'

type Row = { key: string; fund_id: string; label: string; rule: string; amount: string; extra: boolean }

let seq = 0
const nextKey = () => `x${++seq}`

/**
 * Separar fundos de uma venda: divide o valor da entrada entre os fundos (pela regra de cada um
 * e/ou por linhas avulsas, como um terceiro). Fica "reservado" — o dinheiro continua na conta
 * até você enviar para a caixinha (aba Fundos).
 */
export function SplitDrawer({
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
  const funds = data.funds.filter((f) => !f.archived_at)
  const fundName = useMemo(() => new Map(data.funds.map((f) => [f.id, f.name])), [data.funds])
  const saved = entryMoves(data, entry.id)
  const locked = saved.filter((m) => m.status === 'aplicado')
  const lockedTotal = locked.reduce((a, m) => a + m.amount_cents, 0)
  const reserved = saved.filter((m) => m.status === 'reservado')

  const fromRules = (): Row[] =>
    suggestSplit(entry.amount_cents, funds).map((l) => ({
      key: l.key,
      fund_id: l.fund_id,
      label: l.label,
      rule: l.rule,
      amount: moneyField(l.amount_cents),
      extra: false,
    }))

  const [rows, setRows] = useState<Row[]>(() =>
    reserved.length
      ? reserved.map((m) => {
          return {
            key: m.id,
            fund_id: m.fund_id,
            label: m.description,
            rule: '',
            amount: moneyField(m.amount_cents),
            extra: true,
          }
        })
      : fromRules(),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const { busy, run } = useRun(notify, reload)

  const cents = (r: Row) => (r.amount.trim() ? parseMoney(r.amount) : 0)
  const total = rows.reduce((a, r) => a + (cents(r) ?? 0), 0)
  const free = entry.amount_cents - lockedTotal - total
  const over = free < 0

  const patch = (key: string, p: Partial<Row>) =>
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...p } : r)))
  const remove = (key: string) => setRows((list) => list.filter((r) => r.key !== key))

  async function submit() {
    const e: Record<string, string> = {}
    rows.forEach((r) => {
      const c = cents(r)
      if (!r.fund_id) e[`${r.key}:fund`] = 'Escolha o fundo.'
      if (c === null || c <= 0) e[`${r.key}:amount`] = 'Informe um valor maior que zero.'
      if (!r.label.trim()) e[`${r.key}:label`] = 'Descreva (ex.: Terceiro — fotógrafo convidado).'
    })
    setErrors(e)
    setFormError(
      over ? `O total separado passa do valor da entrada em ${brl(-free)}. Reduza alguma linha.` : null,
    )
    if (Object.keys(e).length || over) return
    const lines = rows.map((r) => ({
      fund_id: r.fund_id,
      amount_cents: cents(r)!,
      description: r.label.trim(),
    }))
    const ok = await run(
      () => fin.saveEntrySplit(entry.id, entry.entry_date, lines),
      lines.length
        ? 'Separação salva. O valor segue na conta até você enviar para a caixinha.'
        : 'Separação removida.',
    )
    if (ok) onClose()
  }

  return (
    <Drawer
      title="Separar fundos desta venda"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
            {busy ? 'Salvando…' : rows.length ? 'Salvar separação' : 'Remover separação'}
          </button>
        </>
      }
    >
      <p className="af-note">
        <b>{entry.description}</b> · {brl(entry.amount_cents)}. A separação fica <b>reservada</b>: o dinheiro
        continua na conta até você enviar para a caixinha, na aba Fundos. A reserva{' '}
        <b>acompanha a data do lançamento</b>: se você mudar a data do recebimento, ela vai junto (o que já
        foi enviado à caixinha não muda).
      </p>

      {formError && (
        <p className="af-error" role="alert">
          {formError}
        </p>
      )}

      <div className="fin-split-rows">
        {rows.map((r) => {
          const fund = funds.find((f) => f.id === r.fund_id)
          return (
            <div key={r.key} className="fin-split-row">
              {r.extra ? (
                <div className="fin-grid2">
                  <Field label="Fundo" required error={errors[`${r.key}:fund`]}>
                    <select value={r.fund_id} onChange={(e) => patch(r.key, { fund_id: e.target.value })}>
                      <option value="">Selecione…</option>
                      {funds.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                      {r.fund_id && !funds.some((f) => f.id === r.fund_id) && (
                        <option value={r.fund_id}>{fundName.get(r.fund_id)} (arquivado)</option>
                      )}
                    </select>
                  </Field>
                  <Field label="Valor (R$)" required error={errors[`${r.key}:amount`]}>
                    <input
                      inputMode="decimal"
                      value={r.amount}
                      onChange={(e) => patch(r.key, { amount: e.target.value })}
                      placeholder="0,00"
                    />
                  </Field>
                  <div className="fin-split-wide">
                    <Field label="Descrição" required error={errors[`${r.key}:label`]}>
                      <input
                        value={r.label}
                        onChange={(e) => patch(r.key, { label: e.target.value })}
                        placeholder="Terceiro — fotógrafo convidado"
                      />
                    </Field>
                  </div>
                </div>
              ) : (
                <div className="fin-grid2">
                  <Field
                    label={r.label}
                    hint={r.rule ? `Regra: ${r.rule}` : undefined}
                    required
                    error={errors[`${r.key}:amount`]}
                  >
                    <input
                      inputMode="decimal"
                      value={r.amount}
                      onChange={(e) => patch(r.key, { amount: e.target.value })}
                      placeholder="0,00"
                      aria-label={`Valor para ${r.label}`}
                    />
                  </Field>
                </div>
              )}
              <button
                type="button"
                className="link-button fin-split-x"
                onClick={() => remove(r.key)}
                aria-label={`Tirar ${r.label} da separação`}
              >
                Tirar
              </button>
              {!r.extra && fund && ruleLabel(fund) !== r.rule && (
                <small className="muted">A regra do fundo mudou para {ruleLabel(fund)}.</small>
              )}
            </div>
          )
        })}
      </div>

      <div className="fin-actions">
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() =>
            setRows((list) => [
              ...list,
              { key: nextKey(), fund_id: '', label: '', rule: '', amount: '', extra: true },
            ])
          }
        >
          + Linha avulsa (ex.: terceiro)
        </button>
        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setRows(fromRules())}>
          Recalcular pelas regras
        </button>
      </div>
      {funds.every((f) => !f.percent_bps && !f.fixed_cents) && (
        <p className="af-hint">
          Nenhum fundo tem regra ainda. Defina o percentual ou valor fixo em Fundos → Editar para a proposta
          vir pronta.
        </p>
      )}

      <dl className="fin-split-sum">
        <div>
          <dt>Valor da venda</dt>
          <dd>{brl(entry.amount_cents)}</dd>
        </div>
        {lockedTotal > 0 && (
          <div>
            <dt>Já enviado às caixinhas</dt>
            <dd>− {brl(lockedTotal)}</dd>
          </div>
        )}
        <div>
          <dt>Separando agora</dt>
          <dd>− {brl(total)}</dd>
        </div>
        <div className={over ? 'is-danger' : 'is-total'}>
          <dt>{over ? 'Passou do valor da venda' : 'Fica livre no caixa'}</dt>
          <dd>{brl(free)}</dd>
        </div>
      </dl>
    </Drawer>
  )
}
