import { brl, dateBr, monthName, monthShort, type FinCategory, type FinEntry } from '../domain/finance'
import {
  ROLE_LABEL,
  salesBreakdown,
  salesByMonth,
  type AnnualLine,
  type SalesBreakdown,
} from '../domain/annual'
import type { EntryTarget, TabKey } from './shared'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const hasExtraCategory = (categories: FinCategory[]) =>
  categories.some((c) => c.kind === 'entrada' && c.is_extra && !c.archived_at)

/** Sem nenhuma categoria marcada como venda extra, o valor de extras ficaria sempre zerado: avisa e leva ao cadastro. */
function ExtraHint({ categories, goto }: { categories: FinCategory[]; goto?: (t: TabKey) => void }) {
  if (hasExtraCategory(categories)) return null
  return (
    <p className="form-alert form-alert--warn fin-sales-hint" role="status">
      Nenhuma categoria está marcada como <b>venda extra</b>. Lançamentos que dizem “venda extra” no texto
      continuam saindo dos contratos, mas marque a categoria (ex.: “Venda extra”) em Cadastros → “É venda
      extra” para valer sempre.{' '}
      {goto && (
        <button type="button" className="link-button" onClick={() => goto('cadastros')}>
          Abrir Cadastros
        </button>
      )}
    </p>
  )
}

/**
 * Visão geral do mês: quantos contratos foram fechados, de que tipo, e de onde vem cada real das entradas.
 * Contrato = entrada de segmento à vista ou 1ª parcela. As linhas de baixo somam o total de entradas do mês.
 */
export function MonthSales({
  lines,
  ym,
  monthIndex,
  categories,
  entries,
  goto,
  openEntry,
}: {
  lines: AnnualLine[]
  ym: string
  monthIndex: number
  categories: FinCategory[]
  entries: FinEntry[]
  goto: (t: TabKey) => void
  openEntry: (t?: EntryTarget) => void
}) {
  const inMonth = lines.filter((l) => l.ym === ym && l.kind === 'entrada')
  const s = salesBreakdown(inMonth)
  const row = (
    label: string,
    value: string,
    opts: { sub?: string; top?: boolean; strong?: boolean; indent?: boolean } = {},
  ) => (
    <div
      className={`fin-close-row ${opts.top ? 'is-top' : ''} ${opts.strong ? 'is-strong' : ''} ${opts.indent ? 'is-indent' : ''}`}
    >
      <span>
        {label}
        {opts.sub && <small className="muted"> · {opts.sub}</small>}
      </span>
      <b>{value}</b>
    </div>
  )
  return (
    <section className="af-card fin-sales" aria-label={`Contratos fechados em ${monthName(monthIndex)}`}>
      <div className="fin-card-head">
        <h2>Contratos fechados em {monthName(monthIndex)}</h2>
        <span className="muted">à vista ou 1ª parcela, no mês em que entrou</span>
      </div>
      <ExtraHint categories={categories} goto={goto} />
      {s.contracts.count === 0 ? (
        <p className="muted fin-empty-line">
          Nenhum contrato fechado neste mês (nenhuma entrada de segmento à vista ou 1ª parcela).
        </p>
      ) : (
        <p className="fin-sales-lead">
          <b>{plural(s.contracts.count, 'contrato', 'contratos')}</b> · {brl(s.contracts.cents)}
          {s.contracts.pendingCents > 0 && (
            <small className="muted"> ({brl(s.contracts.pendingCents)} ainda a receber)</small>
          )}
        </p>
      )}
      {s.contracts.bySegment.length > 0 && (
        <ul className="fin-sales-seg" aria-label="Contratos por tipo">
          {s.contracts.bySegment.map((g) => (
            <li key={g.label}>
              <span>
                <b>{g.count}</b> {g.label}
              </span>
              <b>{brl(g.cents)}</b>
            </li>
          ))}
        </ul>
      )}
      <details className="fin-sales-check">
        <summary>Conferir como cada entrada foi contada ({inMonth.length})</summary>
        <p className="af-hint">
          Errou alguma? Clique no lançamento e ajuste “Conta como” (contrato novo, parcela de contrato já
          fechado, venda extra ou outra entrada).
        </p>
        <ul>
          {inMonth.map((l) => (
            <li key={l.id}>
              <span className={`fin-sales-tag is-${l.role}`}>{ROLE_LABEL[l.role!]}</span>
              <span className="fin-sales-who">
                <button
                  type="button"
                  className="link-button"
                  onClick={() => {
                    const entry = entries.find((x) => x.id === l.entryId)
                    if (entry) openEntry({ entry })
                  }}
                >
                  {l.description}
                </button>
                <small className="muted">
                  {dateBr(l.date)} · {l.label} · {l.roleWhy}
                  {!l.done ? ' · a receber' : ''}
                </small>
              </span>
              <b>{brl(l.cents)}</b>
            </li>
          ))}
        </ul>
      </details>
      <h3 className="fin-sales-sub">De onde vieram as entradas do mês</h3>
      <div className="fin-close">
        {row('Contratos fechados', brl(s.contracts.cents), {
          sub: plural(s.contracts.count, 'contrato', 'contratos'),
        })}
        {row('+ Parcelas de contratos anteriores', brl(s.installments.cents), {
          sub: s.installments.count ? plural(s.installments.count, 'parcela', 'parcelas') : 'nenhuma',
          top: true,
        })}
        {row('+ Vendas extras', brl(s.extras.cents), {
          sub: s.extras.count ? plural(s.extras.count, 'lançamento', 'lançamentos') : 'nenhum',
          top: true,
        })}
        {row('+ Aporte, devoluções e outras entradas', brl(s.other.cents), {
          sub: s.other.count ? plural(s.other.count, 'lançamento', 'lançamentos') : 'nenhum',
          top: true,
        })}
        {row('= Entradas do mês', brl(s.total), { top: true, strong: true })}
      </div>
    </section>
  )
}

const cell = (count: number, cents: number) =>
  count || cents ? `${count ? count : ''}${count ? ' · ' : ''}${brl(cents)}` : '—'

/**
 * Balanço do ano: contratos fechados mês a mês por tipo, e logo abaixo o que mais entrou (parcelas antigas,
 * vendas extras, outras entradas) até chegar ao total de entradas do período.
 */
export function AnnualSales({
  lines,
  from,
  to,
  categories,
  goto,
  label,
}: {
  lines: AnnualLine[]
  from: number
  to: number
  categories: FinCategory[]
  goto?: (t: TabKey) => void
  label: string
}) {
  const months = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const by: SalesBreakdown[] = salesByMonth(lines)
  const total = salesBreakdown(lines)
  const labels = total.contracts.bySegment.map((g) => g.label)
  const seg = (m: number, name: string) => by[m]!.contracts.bySegment.find((g) => g.label === name)
  const totalRow = (
    key: string,
    text: string,
    pick: (s: SalesBreakdown) => { count: number; cents: number },
    cls = '',
  ) => (
    <tr key={key} className={cls}>
      <th scope="row">{text}</th>
      {months.map((m) => {
        const v = pick(by[m]!)
        return (
          <td key={m} className="num">
            {cell(v.count, v.cents)}
          </td>
        )
      })}
      <td className="num">
        <b>{cell(pick(total).count, pick(total).cents)}</b>
      </td>
    </tr>
  )
  return (
    <section className="af-card fin-sales" aria-label="Contratos fechados no período">
      <div className="fin-card-head">
        <h2>Contratos fechados em {label}</h2>
        <span className="muted">número · valor que entrou (à vista ou 1ª parcela)</span>
      </div>
      <ExtraHint categories={categories} goto={goto} />
      <div className="fin-kpis">
        <div className="fin-kpi">
          <span className="fin-kpi-label">Contratos fechados</span>
          <strong className="fin-kpi-value">{total.contracts.count}</strong>
          <span className="fin-kpi-sub">
            {total.contracts.count
              ? `${brl(total.contracts.cents)} · ticket médio ${brl(Math.round(total.contracts.cents / total.contracts.count))}`
              : 'nenhum no período'}
          </span>
        </div>
        <div className="fin-kpi">
          <span className="fin-kpi-label">Vendas extras</span>
          <strong className="fin-kpi-value">{brl(total.extras.cents)}</strong>
          <span className="fin-kpi-sub">
            {total.extras.count
              ? plural(total.extras.count, 'lançamento', 'lançamentos')
              : 'nenhum lançamento'}
          </span>
        </div>
        <div className="fin-kpi">
          <span className="fin-kpi-label">Parcelas de contratos anteriores</span>
          <strong className="fin-kpi-value">{brl(total.installments.cents)}</strong>
          <span className="fin-kpi-sub">
            {total.installments.count ? plural(total.installments.count, 'parcela', 'parcelas') : 'nenhuma'}
          </span>
        </div>
      </div>
      <div className="fin-scroll">
        <table className="data-table fin-dre fin-sales-table">
          <thead>
            <tr>
              <th>Tipo de contrato</th>
              {months.map((m) => (
                <th key={m} className="num">
                  {monthShort(m)}
                </th>
              ))}
              <th className="num">Total</th>
            </tr>
          </thead>
          <tbody>
            {labels.length === 0 && (
              <tr>
                <th scope="row" className="muted">
                  Nenhum contrato fechado no período
                </th>
                {months.map((m) => (
                  <td key={m} className="num">
                    —
                  </td>
                ))}
                <td className="num">—</td>
              </tr>
            )}
            {labels.map((name) => {
              const t = total.contracts.bySegment.find((g) => g.label === name)!
              return (
                <tr key={name}>
                  <th scope="row">{name}</th>
                  {months.map((m) => {
                    const v = seg(m, name)
                    return (
                      <td key={m} className="num">
                        {v ? cell(v.count, v.cents) : '—'}
                      </td>
                    )
                  })}
                  <td className="num">
                    <b>{cell(t.count, t.cents)}</b>
                  </td>
                </tr>
              )
            })}
            {totalRow('contracts', 'Contratos fechados', (s) => s.contracts, 'is-subtotal is-entrada')}
            {totalRow('installments', '+ Parcelas de contratos anteriores', (s) => s.installments)}
            {totalRow('extras', '+ Vendas extras', (s) => s.extras)}
            {totalRow('other', '+ Aporte, devoluções e outras entradas', (s) => s.other)}
            <tr className="is-total">
              <th scope="row">= Entradas do período</th>
              {months.map((m) => (
                <td key={m} className="num">
                  {by[m]!.total ? brl(by[m]!.total) : '—'}
                </td>
              ))}
              <td className="num">
                <b>{brl(total.total)}</b>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </section>
  )
}
