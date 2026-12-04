import { useState } from 'react'
import { useAiCenter } from './ai-center-context'
import { AiCenterHeader, PRICES_PATH } from './AiCenterHeader'
import {
  formatBrl,
  formatCount,
  formatDateTime,
  formatDecimal,
  formatPercent,
  formatTokens,
  formatUsd,
} from './format'
import { useNotice } from './use-notice'
import { Link } from 'react-router-dom'
import { modelLabel, type AiCenter } from '../domain/ai-center'
import {
  budgetLevel,
  type AiBudget,
  type BudgetDraft,
  type UsageCall,
  type UsagePeriod,
  type UsageReport,
} from '../domain/consumption'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, SelectField, Spinner, Table, TextField } from '@/shared/ui'

const PERIODS: { period: UsagePeriod; label: string }[] = [
  { period: 'today', label: 'Hoje' },
  { period: 'week', label: 'Esta semana' },
  { period: 'month', label: 'Este mês' },
  { period: 'prevMonth', label: 'Mês passado' },
]

function Money({ usd, rate }: { usd: number; rate: number }) {
  return (
    <>
      {formatUsd(usd)} <span className="ds-muted">≈ {formatBrl(usd, rate)}</span>
    </>
  )
}

function Totals({ report }: { report: UsageReport }) {
  return (
    <div className="ai-stats">
      {PERIODS.map(({ period, label }) => {
        const totals = report.totals[period]
        return (
          <Card key={period} className="ai-stat">
            <p className="ai-summary__eyebrow">{label}</p>
            <p className="ai-stat__value">{formatUsd(totals.costUsd)}</p>
            <p className="ds-muted">
              ≈ {formatBrl(totals.costUsd, report.budget.usdBrl)} · {formatCount(totals.calls)}{' '}
              {totals.calls === 1 ? 'chamada' : 'chamadas'}
              {totals.errors > 0 && ` · ${formatCount(totals.errors)} com erro`}
            </p>
          </Card>
        )
      })}
    </div>
  )
}

const LEVEL_TEXT = {
  sem_orcamento: null,
  ok: null,
  atencao: 'Atenção: o gasto do mês passou de 80% do orçamento.',
  estourado: 'O orçamento do mês foi atingido.',
} as const

const draftOf = (budget: AiBudget): BudgetDraft => ({
  monthly: budget.monthlyUsd === null ? '' : formatDecimal(budget.monthlyUsd),
  block: budget.block,
  usdBrl: formatDecimal(budget.usdBrl),
})

function BudgetCard({
  report,
  busy,
  onSave,
}: {
  report: UsageReport
  busy: boolean
  onSave: (draft: BudgetDraft) => void
}) {
  const [draft, setDraft] = useState(() => draftOf(report.budget))
  const spent = report.totals.month.costUsd
  const { level, ratio } = budgetLevel(spent, report.budget)
  const warning = LEVEL_TEXT[level]
  const rate = report.budget.usdBrl

  return (
    <Card className="ai-section" aria-labelledby="ai-budget-title">
      <h2 id="ai-budget-title">Orçamento mensal</h2>
      <dl className="ai-facts">
        <div>
          <dt>Gasto no mês (estimado)</dt>
          <dd>
            <Money usd={spent} rate={rate} />
          </dd>
        </div>
        <div>
          <dt>Projeção para o mês</dt>
          <dd>
            <Money usd={report.monthProjectionUsd} rate={rate} />
          </dd>
        </div>
        <div>
          <dt>Orçamento</dt>
          <dd>
            {report.budget.monthlyUsd === null ? (
              'Sem limite'
            ) : (
              <Money usd={report.budget.monthlyUsd} rate={rate} />
            )}
          </dd>
        </div>
      </dl>
      {ratio !== null && (
        <div className="ai-meter" data-level={level}>
          <meter
            min={0}
            max={1}
            low={0.8}
            high={0.99}
            optimum={0}
            value={Math.min(ratio, 1)}
            aria-label="Uso do orçamento"
          />
          <span>{formatPercent(ratio)} do orçamento</span>
        </div>
      )}
      {warning && (
        <Alert tone={level === 'estourado' ? 'danger' : 'warning'}>
          {warning}{' '}
          {level === 'estourado' &&
            (report.budget.block
              ? 'As chamadas de IA estão bloqueadas até o mês virar ou o orçamento subir.'
              : 'As chamadas continuam (o bloqueio está desligado).')}
        </Alert>
      )}
      <form
        className="ai-provider__form"
        onSubmit={(event) => {
          event.preventDefault()
          onSave(draft)
        }}
      >
        <div className="ds-form-grid">
          <TextField
            label="Orçamento do mês (US$)"
            inputMode="decimal"
            value={draft.monthly}
            placeholder="sem limite"
            onChange={(event) => setDraft({ ...draft, monthly: event.target.value })}
          />
          <TextField
            label="Cotação do dólar (R$)"
            inputMode="decimal"
            value={draft.usdBrl}
            hint="Só para mostrar os valores em reais."
            onChange={(event) => setDraft({ ...draft, usdBrl: event.target.value })}
          />
        </div>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={draft.block}
            onChange={(event) => setDraft({ ...draft, block: event.target.checked })}
          />
          Bloquear as chamadas de IA ao atingir o orçamento (desligado: só avisa)
        </label>
        <div className="ds-actions">
          <Button type="submit" loading={busy}>
            Salvar orçamento
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Breakdown({ report, center }: { report: UsageReport; center: AiCenter | null }) {
  const purposeLabel = (key: string) => center?.purposes.find((p) => p.key === key)?.label ?? key
  const rate = report.budget.usdBrl
  return (
    <>
      <section className="ai-section" aria-labelledby="ai-by-purpose">
        <h2 id="ai-by-purpose">Por uso, neste mês</h2>
        {report.byPurpose.length === 0 ? (
          <p className="ds-muted">Nenhuma chamada neste mês.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <th scope="col">Uso</th>
                <th scope="col">Chamadas</th>
                <th scope="col">Tokens (entrada / saída)</th>
                <th scope="col">Custo estimado</th>
              </tr>
            </thead>
            <tbody>
              {report.byPurpose.map((row) => (
                <tr key={row.purpose}>
                  <td>{purposeLabel(row.purpose)}</td>
                  <td>
                    {formatCount(row.calls)}
                    {row.errors > 0 && (
                      <span className="ds-muted"> ({formatCount(row.errors)} com erro)</span>
                    )}
                  </td>
                  <td>
                    {formatTokens(row.inputTokens)} / {formatTokens(row.outputTokens)}
                  </td>
                  <td>
                    <Money usd={row.costUsd} rate={rate} />
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>

      <section className="ai-section" aria-labelledby="ai-by-model">
        <h2 id="ai-by-model">Por modelo, neste mês</h2>
        {report.byModel.length === 0 ? (
          <p className="ds-muted">Nenhuma chamada neste mês.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <th scope="col">Modelo</th>
                <th scope="col">Chamadas</th>
                <th scope="col">Tokens (entrada / saída)</th>
                <th scope="col">Custo estimado</th>
              </tr>
            </thead>
            <tbody>
              {report.byModel.map((row) => (
                <tr key={`${row.provider}/${row.modelId}`}>
                  <td>{center ? modelLabel(center, row) : `${row.provider} · ${row.modelId}`}</td>
                  <td>{formatCount(row.calls)}</td>
                  <td>
                    {formatTokens(row.inputTokens)} / {formatTokens(row.outputTokens)}
                  </td>
                  <td>
                    <Money usd={row.costUsd} rate={rate} />
                    {row.unpriced && (
                      <>
                        {' '}
                        <Badge tone="warning">sem preço</Badge>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        )}
      </section>
    </>
  )
}

const costText = (call: UsageCall) => {
  if (!call.ok) return '—'
  if (call.priceSource === 'gratis') return 'Gratuito'
  if (call.costUsd === null) return call.priceSource === 'desconhecido' ? 'Sem preço' : 'Não estimado'
  return formatUsd(call.costUsd)
}

function Statement({ center }: { center: AiCenter | null }) {
  const { consumption } = useAiCenter()
  const [purpose, setPurpose] = useState('')
  const [onlyErrors, setOnlyErrors] = useState(false)
  const { state } = useLoad(
    () => consumption.calls({ purpose, onlyErrors }),
    [consumption, purpose, onlyErrors],
  )
  const purposeLabel = (key: string) => center?.purposes.find((p) => p.key === key)?.label ?? key

  return (
    <section className="ai-section" aria-labelledby="ai-statement">
      <h2 id="ai-statement">Extrato</h2>
      <div className="ds-toolbar">
        <SelectField label="Uso" value={purpose} onChange={(event) => setPurpose(event.target.value)}>
          <option value="">Todos</option>
          {center?.purposes.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </SelectField>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={onlyErrors}
            onChange={(event) => setOnlyErrors(event.target.checked)}
          />
          Só chamadas com erro
        </label>
      </div>
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.length === 0 ? (
          <p className="ds-muted">Nenhuma chamada.</p>
        ) : (
          <Table>
            <thead>
              <tr>
                <th scope="col">Quando</th>
                <th scope="col">Uso</th>
                <th scope="col">Modelo</th>
                <th scope="col">Tokens</th>
                <th scope="col">Duração</th>
                <th scope="col">Custo</th>
                <th scope="col">Resultado</th>
              </tr>
            </thead>
            <tbody>
              {state.value.map((call) => (
                <tr key={call.id}>
                  <td>{formatDateTime(call.occurredAt)}</td>
                  <td>
                    {purposeLabel(call.purpose)}
                    {call.kind === 'transcricao' && <span className="ds-muted"> · transcrição</span>}
                  </td>
                  <td>{center ? modelLabel(center, call) : call.modelId}</td>
                  <td>
                    {call.inputTokens === null
                      ? '—'
                      : `${formatTokens(call.inputTokens)} / ${formatTokens(call.outputTokens ?? 0)}`}
                  </td>
                  <td>{formatDecimal(call.durationMs / 1000)} s</td>
                  <td>{costText(call)}</td>
                  <td>
                    {call.ok ? (
                      <Badge tone="success">OK</Badge>
                    ) : (
                      <span className="ai-test__fail">{call.error}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ))}
    </section>
  )
}

/** Área "Consumo": quanto a IA está sendo usada e quanto custa (estimado), com orçamento mensal. */
export default function ConsumptionPage() {
  const services = useAiCenter()
  const report = useLoad(() => services.consumption.report(), [services.consumption])
  const center = useLoad(() => services.center.load(), [services.center])
  const { busy, notice, run } = useNotice()
  const snapshot = center.state.status === 'ready' ? center.state.value : null

  return (
    <div className="ds-page">
      <AiCenterHeader
        description="Chamadas, tokens e custo estimado da IA em toda a aplicação, e o orçamento do mês."
        notice={notice}
      />
      {report.state.status === 'loading' && <Spinner />}
      {report.state.status === 'error' && <Alert tone="danger">{report.state.message}</Alert>}
      {report.state.status === 'ready' && (
        <>
          <Totals report={report.state.value} />
          {report.state.value.totals.month.unpriced > 0 && (
            <Alert tone="warning">
              {formatCount(report.state.value.totals.month.unpriced)} chamada(s) do mês ficaram sem custo
              estimado (modelo sem preço na tabela ou transcrição de áudio). Cadastre o preço em{' '}
              <Link className="ds-link" to={PRICES_PATH}>
                Preços
              </Link>
              .
            </Alert>
          )}
          <BudgetCard
            key={JSON.stringify(report.state.value.budget)}
            report={report.state.value}
            busy={busy === 'budget'}
            onSave={(draft) =>
              void run(
                'budget',
                () => services.consumption.saveBudget(draft),
                () => {
                  report.reload()
                  return { tone: 'success', text: 'Orçamento salvo.' }
                },
              )
            }
          />
          <Breakdown report={report.state.value} center={snapshot} />
        </>
      )}
      <Statement center={snapshot} />
      <p className="ds-muted">
        Custos são estimativas (tokens × tabela de preços); a cobrança oficial é a fatura de cada provedor.
      </p>
    </div>
  )
}
