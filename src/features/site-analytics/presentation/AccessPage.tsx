import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  PRESETS,
  WEEKDAYS,
  bounceRate,
  conversionRate,
  dayLabel,
  deviceLabel,
  formatCompact,
  formatDecimal,
  formatInt,
  formatPercent,
  pageLabel,
  pagesPerSession,
  pctChange,
  peakSlot,
  rangeFor,
  returningVisitors,
  shares,
  sourceLabel,
  type AccessReport,
  type Preset,
} from '../domain/report'
import { BarList, Heatmap, SplitBar, TrendChart, type BarItem } from './charts'
import { useSiteAnalytics } from './site-analytics-context'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Spinner } from '@/shared/ui'

const weekdayOf = (iso: string) => {
  const d = new Date(`${iso}T12:00:00`)
  return WEEKDAYS[(d.getDay() + 6) % 7]!
}

function Delta({
  current,
  previous,
  lowerIsBetter = false,
}: {
  current: number
  previous: number
  lowerIsBetter?: boolean
}) {
  const change = pctChange(current, previous)
  if (change === null)
    return (
      <span className="sa-delta is-flat">{current > 0 ? 'sem período anterior para comparar' : '—'}</span>
    )
  const flat = Math.abs(change) < 0.5
  const up = change > 0
  const good = flat ? null : up !== lowerIsBetter
  return (
    <span className={`sa-delta ${flat ? 'is-flat' : good ? 'is-good' : 'is-bad'}`}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
        {flat ? (
          <path d="M2 6h8" />
        ) : up ? (
          <path d="M6 10V2M2.5 5.5L6 2l3.5 3.5" />
        ) : (
          <path d="M6 2v8M2.5 6.5L6 10l3.5-3.5" />
        )}
      </svg>
      {flat ? 'estável' : `${up ? '+' : '−'}${formatPercent(Math.abs(change), 0)}`}
      <small>vs. período anterior</small>
    </span>
  )
}

function Kpi({
  label,
  value,
  hint,
  children,
}: {
  label: string
  value: string
  hint?: string
  children?: React.ReactNode
}) {
  return (
    <div className="sa-kpi">
      <span className="sa-kpi-label" title={hint}>
        {label}
      </span>
      <span className="sa-kpi-value">{value}</span>
      {children}
    </div>
  )
}

function Card({
  title,
  sub,
  action,
  children,
  wide,
}: {
  title: string
  sub?: string
  action?: React.ReactNode
  children: React.ReactNode
  wide?: boolean
}) {
  return (
    <section className={`sa-card${wide ? ' sa-card--wide' : ''}`}>
      <header>
        <div>
          <h2>{title}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

export default function AccessPage() {
  const [preset, setPreset] = useState<Preset>('30d')
  return (
    <div className="sa-root">
      <header className="sa-head">
        <div>
          <h1>Acessos</h1>
          <p>
            Visitas anônimas ao site: página principal, login e ficha cadastral. Sem cookies e sem guardar IP;
            a equipe logada não é contada.
          </p>
        </div>
        <div className="sa-periods" role="group" aria-label="Período">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              className={preset === p.key ? 'is-active' : ''}
              aria-pressed={preset === p.key}
              onClick={() => setPreset(p.key)}
            >
              {p.label}
            </button>
          ))}
        </div>
      </header>
      {/* Trocar o período recomeça a leitura do zero (nada de números antigos sob o rótulo novo). */}
      <Loaded key={preset} preset={preset} />
    </div>
  )
}

function Loaded({ preset }: { preset: Preset }) {
  const { analytics } = useSiteAnalytics()
  const [asTable, setAsTable] = useState(false)
  const { state, reload } = useLoad(() => {
    const { from, to } = rangeFor(preset, new Date())
    return analytics.report(from, to)
  }, [analytics, preset])

  // "Ao vivo" e os números se atualizam sozinhos, sem piscar a tela.
  useEffect(() => {
    const id = window.setInterval(reload, 60_000)
    return () => window.clearInterval(id)
  }, [reload])

  if (state.status === 'loading')
    return (
      <div className="sa-state">
        <Spinner />
      </div>
    )
  if (state.status === 'error')
    return (
      <Alert tone="danger">
        {state.message}{' '}
        <button type="button" className="sa-link" onClick={reload}>
          Tentar de novo
        </button>
      </Alert>
    )
  return <Report report={state.value} asTable={asTable} setAsTable={setAsTable} />
}

function Report({
  report,
  asTable,
  setAsTable,
}: {
  report: AccessReport
  asTable: boolean
  setAsTable: (v: boolean) => void
}) {
  const { current: cur, previous: prev } = report
  const peak = useMemo(() => peakSlot(report.heat), [report.heat])
  const labels = report.daily.map((d) => d.day)
  const empty = cur.views === 0

  const pageItems: BarItem[] = report.pages.map((p) => ({
    key: p.key,
    label: pageLabel(p.key),
    value: p.views,
    valueLabel: `${formatInt(p.views)} · ${formatInt(p.visitors)} ${p.visitors === 1 ? 'pessoa' : 'pessoas'}`,
  }))
  const sourceItems: BarItem[] = report.sources.map((s) => ({
    key: s.key,
    label: sourceLabel(s.key),
    value: s.sessions,
    valueLabel: `${formatInt(s.sessions)} ${s.sessions === 1 ? 'visita' : 'visitas'}`,
  }))
  const campaignItems: BarItem[] = report.campaigns.map((s) => ({
    key: s.key,
    label: s.key,
    value: s.sessions,
    valueLabel: `${formatInt(s.sessions)} ${s.sessions === 1 ? 'visita' : 'visitas'}`,
  }))
  const rankedVisitors = (list: AccessReport['browsers']): BarItem[] =>
    shares(list).map(({ item, pct }) => ({
      key: item.key,
      label: item.key,
      value: item.visitors,
      valueLabel: `${formatPercent(pct, 0)} · ${formatInt(item.visitors)}`,
    }))
  const deviceColors: Record<string, string> = {
    desktop: 'var(--sa-1)',
    mobile: 'var(--sa-2)',
    tablet: 'var(--sa-3)',
  }

  return (
    <>
      <p className={`sa-live${report.live > 0 ? ' is-on' : ''}`} role="status">
        <i aria-hidden />
        {report.live > 0
          ? `${formatInt(report.live)} ${report.live === 1 ? 'pessoa' : 'pessoas'} no site agora`
          : 'Ninguém no site agora'}
      </p>
      <section className="sa-kpis" aria-label="Resumo do período">
        <Kpi
          label="Visitantes"
          value={formatCompact(cur.visitors)}
          hint="Pessoas diferentes (navegadores) que abriram o site"
        >
          <Delta current={cur.visitors} previous={prev.visitors} />
        </Kpi>
        <Kpi
          label="Visualizações"
          value={formatCompact(cur.views)}
          hint="Quantas páginas foram abertas no total"
        >
          <Delta current={cur.views} previous={prev.views} />
        </Kpi>
        <Kpi
          label="Contatos gerados"
          value={formatInt(cur.contacts)}
          hint="Pedidos de contato enviados pelo formulário do site"
        >
          <Delta current={cur.contacts} previous={prev.contacts} />
        </Kpi>
        <Kpi
          label="Conversão"
          value={formatPercent(conversionRate(cur), 1)}
          hint="Contatos enviados para cada 100 visitantes"
        >
          <span className="sa-kpi-sub">
            {formatInt(cur.contacts)} de {formatInt(cur.visitors)} visitantes
          </span>
        </Kpi>
        <Kpi
          label="Páginas por visita"
          value={formatDecimal(pagesPerSession(cur))}
          hint="Quantas páginas, em média, cada visita abre"
        >
          <Delta current={pagesPerSession(cur)} previous={pagesPerSession(prev)} />
        </Kpi>
        <Kpi
          label="Saíram na 1ª página"
          value={formatPercent(bounceRate(cur), 0)}
          hint="Visitas que abriram uma página só e foram embora. Quanto menor, melhor."
        >
          <Delta current={bounceRate(cur)} previous={bounceRate(prev)} lowerIsBetter />
        </Kpi>
      </section>

      {empty ? (
        <section className="sa-card sa-card--wide sa-none">
          <h2>Ainda não há visitas neste período</h2>
          <p>
            A contagem começa assim que alguém abre o site público. Visitas da equipe logada, de robôs e de
            quem ativou o “não rastrear” do navegador não entram. Tente um período maior ou volte mais tarde.
          </p>
        </section>
      ) : (
        <div className="sa-grid">
          <Card
            wide
            title="Visitas ao longo do tempo"
            sub={`${dayLabel(report.from)} a ${dayLabel(report.to)}`}
            action={
              <button
                type="button"
                className="sa-link"
                onClick={() => setAsTable(!asTable)}
                aria-pressed={asTable}
              >
                {asTable ? 'Ver gráfico' : 'Ver como tabela'}
              </button>
            }
          >
            {asTable ? (
              <div className="sa-table-wrap" tabIndex={0} role="region" aria-label="Visitas por dia">
                <table className="sa-table">
                  <thead>
                    <tr>
                      <th scope="col">Dia</th>
                      <th scope="col">Visitantes</th>
                      <th scope="col">Visualizações</th>
                      <th scope="col">Contatos</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...report.daily].reverse().map((d) => (
                      <tr key={d.day}>
                        <th scope="row">
                          {dayLabel(d.day)} · {weekdayOf(d.day).slice(0, 3)}
                        </th>
                        <td>{formatInt(d.visitors)}</td>
                        <td>{formatInt(d.views)}</td>
                        <td>{formatInt(d.contacts)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <>
                <ul className="sa-legend sa-legend--row">
                  <li>
                    <i style={{ background: 'var(--sa-1)' }} aria-hidden />
                    Visitantes
                  </li>
                  <li>
                    <i style={{ background: 'var(--sa-2)' }} aria-hidden />
                    Visualizações
                  </li>
                  <li>
                    <i className="sa-legend-marker" style={{ background: 'var(--sa-3)' }} aria-hidden />
                    Dia com contato enviado
                  </li>
                </ul>
                <TrendChart
                  ariaLabel={`Visitantes e visualizações por dia, de ${dayLabel(report.from)} a ${dayLabel(report.to)}. Use a visão em tabela para ver os números.`}
                  labels={labels}
                  tick={(i) => dayLabel(labels[i]!)}
                  describe={(i) => `${weekdayOf(labels[i]!)}, ${dayLabel(labels[i]!)}`}
                  series={[
                    {
                      key: 'visitors',
                      label: 'Visitantes',
                      color: 'var(--sa-1)',
                      values: report.daily.map((d) => d.visitors),
                      area: true,
                    },
                    {
                      key: 'views',
                      label: 'Visualizações',
                      color: 'var(--sa-2)',
                      values: report.daily.map((d) => d.views),
                    },
                  ]}
                  markers={{
                    label: 'Contatos',
                    color: 'var(--sa-3)',
                    values: report.daily.map((d) => d.contacts),
                  }}
                />
              </>
            )}
          </Card>

          <Card title="Páginas mais vistas" sub="Visualizações e pessoas por página">
            <BarList items={pageItems} empty="Sem visitas no período." />
          </Card>

          <Card title="De onde vêm" sub="Visitas por origem (site de onde clicaram ou campanha do link)">
            <BarList items={sourceItems} color="var(--sa-2)" empty="Sem visitas no período." />
            {campaignItems.length > 0 && (
              <>
                <h3 className="sa-sub">Campanhas</h3>
                <BarList items={campaignItems} color="var(--sa-3)" empty="" />
              </>
            )}
          </Card>

          <Card title="Aparelhos" sub="Visitantes por tipo de aparelho">
            <SplitBar
              ariaLabel="Visitantes por tipo de aparelho"
              parts={report.devices.map((d) => ({
                key: d.key,
                label: deviceLabel(d.key),
                value: d.visitors,
                color: deviceColors[d.key] ?? 'var(--sa-1)',
              }))}
            />
          </Card>

          <Card title="Novos e recorrentes" sub="Quem nunca tinha visitado antes e quem já voltou">
            <SplitBar
              ariaLabel="Visitantes novos e recorrentes"
              parts={[
                { key: 'new', label: 'Novos', value: cur.newVisitors, color: 'var(--sa-1)' },
                {
                  key: 'back',
                  label: 'Já tinham visitado',
                  value: returningVisitors(cur),
                  color: 'var(--sa-2)',
                },
              ]}
            />
          </Card>

          <Card title="Navegadores">
            <BarList items={rankedVisitors(report.browsers)} empty="Sem visitas no período." />
          </Card>

          <Card title="Sistemas">
            <BarList
              items={rankedVisitors(report.systems)}
              color="var(--sa-2)"
              empty="Sem visitas no período."
            />
          </Card>

          <Card
            wide
            title="Quando as pessoas visitam"
            sub={
              peak
                ? `Pico: ${WEEKDAYS[peak.dow - 1]}, ${String(peak.hour).padStart(2, '0')}h (horário de Brasília)`
                : 'Horário de Brasília'
            }
          >
            <Heatmap cells={report.heat} />
          </Card>

          <Card wide title="Do acesso ao contato">
            <p className="sa-funnel">
              <b>{formatInt(cur.visitors)}</b> visitantes → <b>{formatInt(cur.contacts)}</b>{' '}
              {cur.contacts === 1 ? 'contato' : 'contatos'} ({formatPercent(conversionRate(cur), 1)}).{' '}
              {cur.contacts > 0 ? (
                <Link to="/painel/clientes/fichas" className="sa-link">
                  Ver os contatos recebidos
                </Link>
              ) : (
                'Os contatos do formulário do site aparecem em Clientes › Fichas e contatos.'
              )}
            </p>
          </Card>
        </div>
      )}
    </>
  )
}
