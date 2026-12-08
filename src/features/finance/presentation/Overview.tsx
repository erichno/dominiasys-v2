import { useEffect, useMemo, useRef, useState } from 'react'
import {
  accountBalances,
  aporteOf,
  brl,
  costEntries,
  costLabeler,
  shareSlices,
  dayMonthBr,
  isOverdue,
  monthEntries,
  monthName,
  monthSeries,
  monthShort,
  mkYm,
  parseYm,
  todayIso,
  type FinEntry,
} from '../domain/finance'
import { annualLines } from '../domain/annual'
import { MonthSales } from './Sales'
import { EmptyCta, Kpi, ShareChart, StatusPill, type Ctx } from './shared'
import { useFinance } from './finance-context'

export function Overview({ data, ym, canEdit, notify, reload, openEntry, goto, setMonth }: Ctx) {
  const fin = useFinance()
  const { y, m } = parseYm(ym)
  const nowYm = todayIso().slice(0, 7)
  const [showProj, setShowProj] = useState(data.settings.show_projection)
  // Hint do gráfico: aparece ao passar o mouse, focar ou clicar/tocar no mês (e fica até tocar fora).
  const [tip, setTip] = useState<number | null>(null)
  const chartRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (tip === null) return
    const outside = (e: PointerEvent) => {
      if (!chartRef.current?.contains(e.target as Node)) setTip(null)
    }
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setTip(null)
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', esc)
    }
  }, [tip])
  const incomeLines = useMemo(
    () => annualLines(data, parseYm(ym).y, { realized: false, onlyIncome: true }),
    [data, ym],
  )
  const series = monthSeries(data, mkYm(y, 0), mkYm(y, 11))
  const cur = series[m]!
  const accBal = ym === nowYm ? accountBalances(data, ym) : []
  const accRest = cur.nowBalance - accBal.reduce((a, x) => a + x.balance, 0)
  const entries = monthEntries(data, ym)
  const proj = ym > nowYm
  const max = Math.max(1, ...series.map((s) => Math.max(s.income, s.expense)))
  const aporteIds = new Set(data.categories.filter((c) => c.is_aporte).map((c) => c.id))
  const segs = shareSlices(entries, data.categories, 'entrada', { warnIds: aporteIds })
  const costList = costEntries(data, ym)
  const costs = shareSlices(costList, data.categories, 'saida', { labelOf: costLabeler(data.categories) })
  const aporte = aporteOf(entries, data.categories)
  const aporteMonths = new Set(
    series.filter((s) => aporteOf(monthEntries(data, s.ym), data.categories).total > 0).map((s) => s.ym),
  )
  const hasCardItems = costList.some((e) => e.origin)
  const dues = entries.filter((e) => e.kind === 'saida' && e.status !== 'pago').slice(0, 6)
  const late = entries.filter((e) => isOverdue(e))
  const hasAny = data.entries.length > 0

  if (!hasAny)
    return (
      <EmptyCta
        title="Nenhum lançamento ainda"
        text="Registre a primeira entrada ou saída para ver o fluxo de caixa, o fechamento do mês e as metas. Também dá para importar um extrato do banco."
        action={
          canEdit ? (
            <div className="fin-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openEntry()}>
                + Lançamento
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => goto('extratos')}>
                Importar extrato
              </button>
            </div>
          ) : undefined
        }
      />
    )

  const noBalance = !cur.tracked
  const closeNote = !cur.tracked
    ? 'Este mês é anterior à abertura das contas, então não há saldo. Os totais de entradas e saídas continuam valendo.'
    : cur.projected < 0
      ? cur.reserved > 0 && cur.fim + cur.scheduled >= 0
        ? 'Depois de separar as reservas para os fundos, o mês fecha negativo. Considere reduzir o que vai para os fundos, resgatar de um fundo ou reprogramar pagamentos em aberto.'
        : 'O mês fecha negativo. Considere resgatar de um fundo ou reprogramar pagamentos em aberto.'
      : ym === nowYm
        ? 'Mês em andamento — o saldo final já desconta as reservas que ainda vão para os fundos e muda conforme você marca entradas e pagamentos.'
        : proj
          ? 'Projeção com base nos lançamentos programados e parcelas.'
          : 'Mês fechado.'

  async function toggleProj(v: boolean) {
    setShowProj(v)
    if (!canEdit) return
    try {
      await fin.saveSettings({ show_projection: v })
      reload()
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível salvar a preferência.')
    }
  }

  const row = (
    label: string,
    value: string,
    opts: { top?: boolean; strong?: boolean; tone?: 'ok' | 'danger' } = {},
  ) => (
    <div className={`fin-close-row ${opts.top ? 'is-top' : ''} ${opts.strong ? 'is-strong' : ''}`}>
      <span>{label}</span>
      <b className={opts.tone ? `is-${opts.tone}` : ''}>{value}</b>
    </div>
  )

  return (
    <>
      {late.length > 0 && (
        <p className="form-alert form-alert--warn" role="status">
          {late.length} {late.length === 1 ? 'lançamento vencido' : 'lançamentos vencidos'} neste mês sem
          baixa.{' '}
          <button type="button" className="link-button" onClick={() => goto('lancamentos')}>
            Ver lançamentos
          </button>
        </p>
      )}
      {aporte.total > 0 && (
        <p className="form-alert form-alert--warn fin-aporte-alert" role="status">
          <b>Aporte extra neste mês: {brl(aporte.total)}.</b> Entrou dinheiro de fora da empresa no caixa
          {aporte.pending > 0 ? ` (${brl(aporte.pending)} ainda a receber)` : ''}.
          {cur.tracked
            ? ` Sem esse aporte, o saldo final do mês seria ${brl(cur.projected - aporte.total)}.`
            : ''}{' '}
          <button type="button" className="link-button" onClick={() => goto('lancamentos')}>
            Ver lançamentos
          </button>
        </p>
      )}
      <section className="fin-kpis">
        <Kpi
          label="Saldo no dia 1"
          value={noBalance ? '—' : brl(cur.ini)}
          sub={noBalance ? 'Antes da abertura das contas' : 'Soma das contas correntes'}
          tone={cur.ini < 0 ? 'danger' : undefined}
        />
        <Kpi
          label={proj ? 'Entradas previstas' : 'Entradas do mês'}
          value={brl(cur.income)}
          sub={[
            cur.incomePending > 0 ? `${brl(cur.incomePending)} ainda a receber` : 'Tudo recebido',
            aporte.total > 0 ? `inclui ${brl(aporte.total)} de aporte` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          tone="ok"
        />
        <Kpi
          label={proj ? 'Saídas previstas' : 'Saídas do mês'}
          value={brl(cur.expense)}
          sub={cur.expenseOpen > 0 ? `${brl(cur.expenseOpen)} em aberto ou programado` : 'Tudo pago'}
        />
        <Kpi
          label="Saldo final projetado"
          value={noBalance ? '—' : brl(cur.projected)}
          sub={[
            cur.fundNet < 0
              ? `Inclui resgate de ${brl(-cur.fundNet)} dos fundos`
              : cur.fundNet > 0
                ? `Após aplicar ${brl(cur.fundNet)} nos fundos`
                : 'Sem movimento em fundos',
            cur.scheduled > 0 ? `Já soma ${brl(cur.scheduled)} de resgate programado` : '',
            cur.reserved > 0 ? `Já desconta ${brl(cur.reserved)} reservados para os fundos` : '',
          ]
            .filter(Boolean)
            .join(' · ')}
          tone={!noBalance && cur.projected < 0 ? 'danger' : undefined}
        />
      </section>

      {ym === nowYm && cur.tracked && (
        <section className="af-card fin-bridge" aria-label="Do saldo de hoje ao saldo do último dia">
          <div className="fin-bridge-head">
            <h2>Do saldo de hoje ao último dia</h2>
            <span className="muted">
              O valor de hoje é o que deve bater com o banco: só conta o que já foi recebido e pago.
            </span>
          </div>
          <div className={`fin-bridge-flow ${accBal.length > 1 ? 'has-accs' : ''}`}>
            <div className="fin-bridge-step is-now">
              <span>Na conta hoje</span>
              <b className={cur.nowBalance < 0 ? 'is-danger' : ''}>{brl(cur.nowBalance)}</b>
              <small>para bater com o banco</small>
              {accBal.length > 1 && (
                <ul className="fin-bridge-accs" aria-label="Saldo de hoje por conta corrente">
                  {accBal.map((x) => (
                    <li key={x.account.id}>
                      <span>{x.account.name.trim()}</span>
                      <b className={x.balance < 0 ? 'is-danger' : ''}>{brl(x.balance)}</b>
                    </li>
                  ))}
                  {accRest !== 0 && (
                    <li title="Movimento sem conta definida (por exemplo, fundos antigos). Defina a conta em Fundos e reservas.">
                      <span>Sem conta definida</span>
                      <b className={accRest < 0 ? 'is-danger' : ''}>{brl(accRest)}</b>
                    </li>
                  )}
                </ul>
              )}
            </div>
            <div className="fin-bridge-step">
              <span>+ Ainda a receber</span>
              <b className="is-ok">{brl(cur.pendIncome)}</b>
              <small>
                {cur.pendIncomeN === 0
                  ? 'nada pendente'
                  : `${cur.pendIncomeN} ${cur.pendIncomeN === 1 ? 'lançamento' : 'lançamentos'}`}
              </small>
            </div>
            <div className="fin-bridge-step">
              <span>− Ainda a pagar</span>
              <b>{brl(-cur.pendExpense)}</b>
              <small>
                {cur.pendExpenseN === 0
                  ? 'nada pendente'
                  : `${cur.pendExpenseN} ${cur.pendExpenseN === 1 ? 'pagamento' : 'pagamentos'}`}
              </small>
            </div>
            {cur.scheduled > 0 && (
              <div className="fin-bridge-step">
                <span>+ Resgate programado</span>
                <b className="is-ok">{brl(cur.scheduled)}</b>
                <small>volta dos fundos para a conta</small>
              </div>
            )}
            {cur.reserved > 0 && (
              <div className="fin-bridge-step">
                <span>− Reservado p/ fundos</span>
                <b>{brl(-cur.reserved)}</b>
                <small>ainda na conta hoje</small>
              </div>
            )}
            <div className="fin-bridge-step is-end">
              <span>= Sobra no último dia</span>
              <b className={cur.projected < 0 ? 'is-danger' : ''}>{brl(cur.projected)}</b>
              <small>projetado</small>
            </div>
          </div>
          {(cur.pendIncomeN > 0 || cur.pendExpenseN > 0) && (
            <button type="button" className="link-button" onClick={() => goto('lancamentos')}>
              Ver o que falta dar baixa
            </button>
          )}
        </section>
      )}

      <section className="fin-split">
        <div className="af-card fin-chart-card">
          <div className="fin-card-head">
            <h2>Fluxo de caixa {y}</h2>
            <div className="fin-legend">
              <span>
                <i className="fin-sw is-ok" />
                Entradas
              </span>
              <span>
                <i className="fin-sw is-gray" />
                Saídas
              </span>
              <span>
                <i className="fin-sw is-dash" />
                Previsto
              </span>
              <label className="fin-check">
                <input type="checkbox" checked={showProj} onChange={(e) => toggleProj(e.target.checked)} />
                Mostrar previsão
              </label>
            </div>
          </div>
          <div className="fin-chart-wrap" ref={chartRef}>
            <div className="fin-chart" role="group" aria-label={`Entradas e saídas mensais de ${y}`}>
              {series.map((s, i) => {
                const future = s.ym > nowYm
                const hide = future && !showProj
                return (
                  <button
                    key={s.ym}
                    type="button"
                    className={`fin-chart-col ${i === m ? 'is-sel' : ''} ${tip === i ? 'is-tip' : ''}`}
                    aria-label={`${monthName(i)}${future ? ' (previsto)' : ''}: entradas ${brl(s.income)}, saídas ${brl(s.expense)}, resultado ${brl(s.income - s.expense)}`}
                    onPointerEnter={(e) => {
                      if (e.pointerType === 'mouse') setTip(i)
                    }}
                    onPointerLeave={(e) => {
                      if (e.pointerType === 'mouse') setTip((t) => (t === i ? null : t))
                    }}
                    onFocus={() => setTip(i)}
                    onBlur={() => setTip((t) => (t === i ? null : t))}
                    onClick={() => {
                      setMonth(s.ym)
                      setTip(i)
                    }}
                  >
                    <i
                      className={`fin-bar-in ${future ? 'is-future' : ''}`}
                      style={{ height: hide ? 0 : `${Math.round((s.income / max) * 100)}%` }}
                    />
                    <i
                      className={`fin-bar-out ${future ? 'is-future' : ''}`}
                      style={{ height: hide ? 0 : `${Math.round((s.expense / max) * 100)}%` }}
                    />
                  </button>
                )
              })}
            </div>
            {tip !== null && series[tip] && (
              <ChartTip s={series[tip]} i={tip} future={series[tip].ym > nowYm} />
            )}
          </div>
          <div className="fin-chart-labels">
            {series.map((s, i) => (
              <span
                key={s.ym}
                className={`${i === m ? 'is-sel' : ''} ${aporteMonths.has(s.ym) ? 'has-aporte' : ''}`}
                title={aporteMonths.has(s.ym) ? 'Houve aporte extra neste mês' : undefined}
              >
                {monthShort(i)}
              </span>
            ))}
          </div>
        </div>

        <div className="af-card fin-close-card">
          <h2>Fechamento de {monthName(m)}</h2>
          <div className="fin-close">
            {row('Saldo no dia 1', noBalance ? '—' : brl(cur.ini))}
            {row('+ Entradas', brl(cur.income), { top: true, tone: 'ok' })}
            {aporte.total > 0 &&
              row('↳ aporte extra (dinheiro de fora)', brl(aporte.total), { tone: 'danger' })}
            {row('− Custos programados', brl(-cur.expense), { top: true })}
            {row(cur.fundNet < 0 ? '+ Resgate dos fundos' : '− Aplicação nos fundos', brl(-cur.fundNet), {
              top: true,
            })}
            {cur.scheduled > 0 &&
              row('+ Resgate programado (ainda não feito)', brl(cur.scheduled), { top: true, tone: 'ok' })}
            {cur.reserved > 0 && row('− Reservado para os fundos', brl(-cur.reserved), { top: true })}
            {row(
              cur.reserved > 0 || cur.scheduled > 0 ? '= Sobra no último dia' : '= Saldo final',
              noBalance ? '—' : brl(cur.projected),
              { top: true, strong: true, tone: !noBalance && cur.projected < 0 ? 'danger' : undefined },
            )}
          </div>
          <p className="muted fin-note">{closeNote}</p>
        </div>
      </section>

      <MonthSales
        lines={incomeLines}
        ym={ym}
        monthIndex={m}
        categories={data.categories}
        entries={data.entries}
        goto={goto}
        openEntry={openEntry}
      />

      <section className="fin-trio">
        <div className="af-card">
          <h2>Entradas por segmento</h2>
          <ShareChart
            slices={segs.slices}
            total={segs.total}
            label="Entradas por segmento"
            totalLabel="Entradas"
          />
        </div>
        <div className="af-card">
          <h2>Distribuição de custos</h2>
          <ShareChart
            slices={costs.slices}
            total={costs.total}
            label="Distribuição de custos"
            totalLabel="Custos"
          />
          {hasCardItems && (
            <p className="af-hint">
              Vale quando o dinheiro sai da conta: as faturas pagas no mês entram repartidas pelas categorias
              dos itens delas. O total é o mesmo das saídas do mês.
            </p>
          )}
        </div>
        <div className="af-card">
          <h2>Próximos vencimentos</h2>
          {dues.length === 0 ? (
            <p className="muted fin-empty-line">Nenhum pagamento em aberto neste mês.</p>
          ) : (
            <div className="fin-dues">
              {dues.map((d: FinEntry) => (
                <button key={d.id} type="button" className="fin-due" onClick={() => openEntry({ entry: d })}>
                  <span className="fin-due-day">{dayMonthBr(d.entry_date)}</span>
                  <span className="fin-due-main">
                    <b>{d.description}</b>
                    <small>
                      {data.categories.find((c) => c.id === d.category_id)?.name ?? 'Sem categoria'}
                    </small>
                  </span>
                  <span className="fin-due-side">
                    <b>{brl(d.amount_cents)}</b>
                    <StatusPill entry={d} />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>
    </>
  )
}

/** Valores do mês sob o gráfico de fluxo de caixa: entradas, saídas, resultado e saldo, com o previsto à parte. */
function ChartTip({
  s,
  i,
  future,
}: {
  s: ReturnType<typeof monthSeries>[number]
  i: number
  future: boolean
}) {
  const side = i <= 3 ? 'is-left' : i >= 8 ? 'is-right' : 'is-mid'
  const pos =
    side === 'is-left'
      ? { left: `${(i / 12) * 100}%` }
      : side === 'is-right'
        ? { right: `${((11 - i) / 12) * 100}%` }
        : { left: `${((i + 0.5) / 12) * 100}%` }
  const result = s.income - s.expense
  return (
    <div className={`fin-chart-tip ${side}`} style={pos} role="status">
      <b>
        {monthName(i)}
        {future ? ' · previsto' : ''}
      </b>
      <dl>
        <dt>Entradas</dt>
        <dd className="is-ok">{brl(s.income)}</dd>
        {s.incomePending > 0 && (
          <>
            <dt className="is-sub">a receber</dt>
            <dd className="is-sub">{brl(s.incomePending)}</dd>
          </>
        )}
        <dt>Saídas</dt>
        <dd>{brl(s.expense)}</dd>
        {s.expenseOpen > 0 && (
          <>
            <dt className="is-sub">em aberto ou programado</dt>
            <dd className="is-sub">{brl(s.expenseOpen)}</dd>
          </>
        )}
        <dt className="is-total">Resultado</dt>
        <dd className={`is-total ${result < 0 ? 'is-danger' : 'is-ok'}`}>{brl(result)}</dd>
        {s.tracked && s.scheduled > 0 && (
          <>
            <dt className="is-sub">resgate programado</dt>
            <dd className="is-sub">{brl(s.scheduled)}</dd>
          </>
        )}
        {s.tracked && s.reserved > 0 && (
          <>
            <dt className="is-sub">reservado p/ fundos</dt>
            <dd className="is-sub">{brl(s.reserved)}</dd>
          </>
        )}
        {s.tracked && (
          <>
            <dt>{s.reserved > 0 || s.scheduled > 0 ? 'Sobra no último dia' : 'Saldo final'}</dt>
            <dd className={s.projected < 0 ? 'is-danger' : ''}>{brl(s.projected)}</dd>
          </>
        )}
      </dl>
    </div>
  )
}
