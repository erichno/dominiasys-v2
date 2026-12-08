import { useCallback, useEffect, useMemo, useState } from 'react'
import { brl, dateBr, monthName, monthShort, parseYm, todayIso, type EntryKind } from '../domain/finance'
import {
  annualLines,
  annualMatrix,
  applyFilter,
  emptyFilter,
  filterActive,
  insightsPayload,
  selectionSummary,
  totals,
  type AnnualFilter,
  type AnnualLine,
  type FinGroup,
  type Insight,
} from '../domain/annual'
import { AnnualSales } from './Sales'
import { Kpi, type Ctx } from './shared'
import { useFinance } from './finance-context'

const pct = (v: number | null, digits = 1) =>
  v == null ? '—' : `${(v * 100).toLocaleString('pt-BR', { maximumFractionDigits: digits })}%`
const delta = (cur: number, prev: number) => (prev ? (cur - prev) / Math.abs(prev) : null)
const PERIODS: { label: string; from: number; to: number }[] = [
  { label: 'Ano todo', from: 0, to: 11 },
  { label: '1º semestre', from: 0, to: 5 },
  { label: '2º semestre', from: 6, to: 11 },
  { label: '1º tri', from: 0, to: 2 },
  { label: '2º tri', from: 3, to: 5 },
  { label: '3º tri', from: 6, to: 8 },
  { label: '4º tri', from: 9, to: 11 },
]
const INSIGHT_LABEL: Record<Insight['kind'], string> = {
  alerta: 'Alerta',
  oportunidade: 'Oportunidade',
  observacao: 'Observação',
}

/** Gráfico simples de colunas por mês (uma ou duas séries), no mesmo estilo do fluxo de caixa. */
function MonthBars({
  a,
  b,
  from,
  to,
  labelA,
  labelB,
}: {
  a: number[]
  b?: number[]
  from: number
  to: number
  labelA: string
  labelB?: string
}) {
  const months = Array.from({ length: to - from + 1 }, (_, i) => from + i)
  const max = Math.max(1, ...months.map((m) => Math.max(Math.abs(a[m] ?? 0), b ? Math.abs(b[m] ?? 0) : 0)))
  return (
    <>
      <div
        className="fin-chart fin-annual-chart"
        role="img"
        aria-label={months
          .map(
            (m) => `${monthName(m)}: ${labelA} ${brl(a[m] ?? 0)}${b ? `, ${labelB} ${brl(b[m] ?? 0)}` : ''}`,
          )
          .join('; ')}
      >
        {months.map((m) => (
          <div
            key={m}
            className="fin-chart-col"
            title={`${monthName(m)} · ${labelA}: ${brl(a[m] ?? 0)}${b ? ` · ${labelB}: ${brl(b[m] ?? 0)}` : ''}`}
          >
            <i
              className="fin-bar-in"
              style={{ height: `${Math.round((Math.max(0, a[m] ?? 0) / max) * 100)}%` }}
            />
            {b && (
              <i
                className="fin-bar-out"
                style={{ height: `${Math.round((Math.max(0, b[m] ?? 0) / max) * 100)}%` }}
              />
            )}
          </div>
        ))}
      </div>
      <div className="fin-chart-labels">
        {months.map((m) => (
          <span key={m}>{monthShort(m)}</span>
        ))}
      </div>
    </>
  )
}

/** Seleção múltipla compacta (abre uma lista de caixas de marcar). */
function MultiPick({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: { id: string; label: string; hint?: string }[]
  value: string[]
  onChange: (v: string[]) => void
}) {
  const chosen = options.filter((o) => value.includes(o.id))
  return (
    <details className="fin-multi">
      <summary>
        {label}:{' '}
        <b>
          {chosen.length
            ? chosen.length <= 2
              ? chosen.map((c) => c.label).join(', ')
              : `${chosen.length} selecionados`
            : 'todos'}
        </b>
      </summary>
      <div className="fin-multi-list">
        {value.length > 0 && (
          <button type="button" className="link-button" onClick={() => onChange([])}>
            Limpar
          </button>
        )}
        {options.map((o) => (
          <label key={o.id} className="fin-check">
            <input
              type="checkbox"
              checked={value.includes(o.id)}
              onChange={(e) =>
                onChange(e.target.checked ? [...value, o.id] : value.filter((x) => x !== o.id))
              }
            />
            {o.label}
            {o.hint && <small className="muted"> · {o.hint}</small>}
          </label>
        ))}
      </div>
    </details>
  )
}

/** Cadastro dos grupos de análise (lente de leitura: os lançamentos não mudam). */
function GroupsEditor({ groups, ctx, onSaved }: { groups: FinGroup[]; ctx: Ctx; onSaved: () => void }) {
  const fin = useFinance()
  const { data, canEdit, notify } = ctx
  const [edit, setEdit] = useState<(Omit<FinGroup, 'id'> & { id?: string; kw: string }) | null>(null)
  const cats = (kind: EntryKind) =>
    data.categories.filter((c) => c.kind === kind && !c.archived_at && !c.settles_card)
  const names = new Map(data.categories.map((c) => [c.id, c.name]))
  const save = async () => {
    if (!edit) return
    if (edit.name.trim().length < 2) return notify('error', 'Dê um nome ao grupo.')
    if (!edit.category_ids.length) return notify('error', 'Escolha pelo menos uma categoria.')
    try {
      await fin.saveGroup({
        ...edit,
        keywords: edit.kw
          .split(',')
          .map((k) => k.trim())
          .filter(Boolean),
      })
      setEdit(null)
      notify('ok', 'Grupo salvo.')
      onSaved()
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Falha ao salvar.')
    }
  }
  return (
    <details className="af-card fin-groups">
      <summary>
        <h2>Grupos de análise</h2>{' '}
        <span className="muted">
          {groups.length} grupo(s) · juntam categorias para responder perguntas como “quanto gastei com mão de
          obra?”
        </span>
      </summary>
      <ul className="fin-groups-list">
        {groups.map((g) => (
          <li key={g.id}>
            <div>
              <b>{g.name}</b>{' '}
              <small className="muted">· {g.kind === 'entrada' ? 'entradas' : 'saídas'}</small>
              <p className="muted">
                {g.category_ids.map((id) => names.get(id) ?? '?').join(', ')}
                {g.keywords.length ? ` · só com: ${g.keywords.join(', ')}` : ''}
              </p>
            </div>
            {canEdit && (
              <span className="fin-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setEdit({ ...g, kw: g.keywords.join(', ') })}
                >
                  Editar
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    if (!confirm(`Excluir o grupo “${g.name}”? Os lançamentos não mudam.`)) return
                    fin
                      .deleteGroup(g.id)
                      .then(onSaved)
                      .catch((e) => notify('error', e.message))
                  }}
                >
                  Excluir
                </button>
              </span>
            )}
          </li>
        ))}
      </ul>
      {canEdit && !edit && (
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() =>
            setEdit({
              name: '',
              kind: 'saida',
              category_ids: [],
              keywords: [],
              kw: '',
              position: groups.length + 1,
            })
          }
        >
          + Grupo
        </button>
      )}
      {edit && (
        <div className="fin-group-form">
          <div className="af-row">
            <label className="af-field">
              <span>Nome</span>
              <input
                value={edit.name}
                onChange={(e) => setEdit({ ...edit, name: e.target.value.slice(0, 60) })}
                placeholder="Mão de obra"
              />
            </label>
            <label className="af-field">
              <span>Tipo</span>
              <select
                value={edit.kind}
                onChange={(e) => setEdit({ ...edit, kind: e.target.value as EntryKind, category_ids: [] })}
              >
                <option value="saida">Saídas (custos)</option>
                <option value="entrada">Entradas</option>
              </select>
            </label>
          </div>
          <p className="muted">Categorias do grupo:</p>
          <div className="fin-group-cats">
            {cats(edit.kind).map((c) => (
              <label key={c.id} className="fin-check">
                <input
                  type="checkbox"
                  checked={edit.category_ids.includes(c.id)}
                  onChange={(e) =>
                    setEdit({
                      ...edit,
                      category_ids: e.target.checked
                        ? [...edit.category_ids, c.id]
                        : edit.category_ids.filter((x) => x !== c.id),
                    })
                  }
                />
                {c.name}
              </label>
            ))}
          </div>
          <label className="af-field">
            <span>Só lançamentos cuja descrição contém (opcional, separe por vírgula)</span>
            <input
              value={edit.kw}
              onChange={(e) => setEdit({ ...edit, kw: e.target.value })}
              placeholder="tráfego, ads, anúncio"
            />
          </label>
          <p className="af-hint">
            Ex.: “Marketing” = categoria Investimento + palavras “tráfego, ads”. Sem palavras, entra tudo das
            categorias marcadas. Num lançamento que cabe em dois grupos, o demonstrativo usa o primeiro da
            lista.
          </p>
          <div className="fin-actions">
            <button type="button" className="btn btn-primary btn-sm" onClick={save}>
              Salvar grupo
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEdit(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
    </details>
  )
}

/** Finanças → Balanço do ano: fechamento anual, mês a mês, com filtros, grupos e análise com IA. */
export function Annual(ctx: Ctx) {
  const fin = useFinance()
  const { data, ym, openEntry, goto } = ctx
  const { y } = parseYm(ym)
  const [groups, setGroups] = useState<FinGroup[]>([])
  const [realized, setRealized] = useState(true)
  const [filter, setFilter] = useState<AnnualFilter>(emptyFilter())
  const [showLines, setShowLines] = useState(false)
  const [ai, setAi] = useState<{ summary: string; insights: Insight[] } | null>(null)
  const [aiBusy, setAiBusy] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const [question, setQuestion] = useState('')

  const reloadGroups = useCallback(() => {
    fin
      .loadGroups()
      .then(setGroups)
      .catch(() => setGroups([]))
  }, [fin])
  useEffect(reloadGroups, [reloadGroups])

  const lines = useMemo(() => annualLines(data, y, { realized }), [data, y, realized])
  const prevLines = useMemo(() => annualLines(data, y - 1, { realized }), [data, y, realized])
  const { fromMonth, toMonth } = filter
  const range = useMemo(() => ({ ...emptyFilter(), fromMonth, toMonth }), [fromMonth, toMonth])
  const inRange = useMemo(() => applyFilter(lines, range, groups), [lines, range, groups])
  const prevInRange = useMemo(() => applyFilter(prevLines, range, groups), [prevLines, range, groups])
  const t = totals(inRange)
  const pt = totals(prevInRange)
  const hasPrev = prevInRange.length > 0
  const months = filter.toMonth - filter.fromMonth + 1
  // Média mensal: no ano corrente, só os meses que já passaram (no "Realizado", os futuros estão vazios).
  const today = parseYm(todayIso().slice(0, 7))
  const elapsed =
    realized && y === today.y
      ? Math.max(1, Math.min(filter.toMonth, today.m) - filter.fromMonth + 1)
      : y > today.y && realized
        ? 1
        : months
  const matrix = useMemo(() => annualMatrix(inRange, groups), [inRange, groups])
  const selected = useMemo(
    () => (filterActive(filter) ? applyFilter(lines, filter, groups) : []),
    [lines, filter, groups],
  )
  const summary = selectionSummary(selected, elapsed)
  const selKind =
    selected.length && selected.every((l) => l.kind === 'entrada')
      ? 'entrada'
      : selected.every((l) => l.kind === 'saida')
        ? 'saida'
        : 'misto'
  const prevSel = filterActive(filter)
    ? selectionSummary(applyFilter(prevLines, filter, groups), months)
    : null
  const proLabore = groups.find((g) => /pr[oó].?labore/i.test(g.name))
  const proLaboreTotal = proLabore
    ? selectionSummary(applyFilter(inRange, { ...range, groupIds: [proLabore.id] }, groups), months).total
    : null
  const revenueByMonth = matrix.find((r) => r.key === 'revenue')?.months ?? Array(12).fill(0)
  const costsByMonth = matrix.find((r) => r.key === 'costs')?.months ?? Array(12).fill(0)
  const accounts = data.accounts.filter((a) => !a.archived_at)
  const cats = data.categories.filter((c) => !c.archived_at && !c.settles_card)
  const topIncome = matrix
    .filter((r) => r.level === 'item' && r.kind === 'entrada' && r.categoryLabel && r.total > 0)
    .slice(0, 4)
  const catByName = new Map(data.categories.map((c) => [c.name, c.id]))
  const setF = (patch: Partial<AnnualFilter>) => setFilter((f) => ({ ...f, ...patch }))
  const quick = (patch: Partial<AnnualFilter>) =>
    setFilter({ ...emptyFilter(), fromMonth: filter.fromMonth, toMonth: filter.toMonth, ...patch })
  const rangeLabel =
    months === 12 ? String(y) : `${monthShort(filter.fromMonth)}–${monthShort(filter.toMonth)} ${y}`

  const askAi = async () => {
    setAiBusy(true)
    setAiError(null)
    try {
      setAi(
        await fin.annualInsights(
          insightsPayload(y, inRange, hasPrev ? prevInRange : null, groups, data.categories, elapsed),
          question,
        ),
      )
    } catch (e) {
      setAiError(e instanceof Error ? e.message : 'Falha ao analisar.')
    } finally {
      setAiBusy(false)
    }
  }

  const openLine = (l: AnnualLine) => {
    const entry = data.entries.find((e) => e.id === l.entryId)
    if (entry) openEntry({ entry })
  }

  return (
    <div className="fin-annual">
      <div className="fin-annual-bar">
        <h2>Balanço de {rangeLabel}</h2>
        <div className="fin-annual-periods" role="group" aria-label="Período">
          {PERIODS.map((p) => (
            <button
              key={p.label}
              type="button"
              className={filter.fromMonth === p.from && filter.toMonth === p.to ? 'is-active' : ''}
              onClick={() => setF({ fromMonth: p.from, toMonth: p.to })}
            >
              {p.label}
            </button>
          ))}
        </div>
        <div className="fin-annual-regime" role="group" aria-label="O que entra na conta">
          <button
            type="button"
            className={realized ? 'is-active' : ''}
            onClick={() => setRealized(true)}
            title="Só o que já foi recebido ou pago"
          >
            Realizado
          </button>
          <button
            type="button"
            className={!realized ? 'is-active' : ''}
            onClick={() => setRealized(false)}
            title="Inclui a receber, em aberto e programado"
          >
            Com previsto
          </button>
        </div>
      </div>

      <div className="fin-kpis">
        <Kpi
          label="Faturamento"
          value={brl(t.revenue)}
          sub={
            hasPrev
              ? `${pct(delta(t.revenue, pt.revenue), 0)} vs ${y - 1}`
              : `média ${brl(Math.round(t.revenue / elapsed))}/mês`
          }
          tone="ok"
        />
        <Kpi
          label="Custos"
          value={brl(t.costs)}
          sub={
            hasPrev
              ? `${pct(delta(t.costs, pt.costs), 0)} vs ${y - 1}`
              : `${pct(t.revenue ? t.costs / t.revenue : null, 0)} do faturamento`
          }
        />
        <Kpi
          label="Resultado"
          value={brl(t.result)}
          sub={`margem ${pct(t.margin, 0)}`}
          tone={t.result < 0 ? 'danger' : 'ok'}
        />
        {proLaboreTotal != null ? (
          <Kpi
            label="Pró-labore"
            value={brl(proLaboreTotal)}
            sub={`${pct(t.revenue ? proLaboreTotal / t.revenue : null, 0)} do faturamento`}
          />
        ) : (
          <Kpi label="Outras entradas" value={brl(t.otherIncome)} sub="aporte, reembolso, rendimento" />
        )}
      </div>

      <section className="af-card">
        <div className="fin-card-head">
          <h2>Faturamento × custos, mês a mês</h2>
          <div className="fin-legend">
            <span>
              <i className="fin-sw is-ok" />
              Faturamento
            </span>
            <span>
              <i className="fin-sw is-gray" />
              Custos
            </span>
          </div>
        </div>
        <MonthBars
          a={revenueByMonth}
          b={costsByMonth}
          from={filter.fromMonth}
          to={filter.toMonth}
          labelA="faturamento"
          labelB="custos"
        />
      </section>

      <AnnualSales
        lines={inRange}
        from={filter.fromMonth}
        to={filter.toMonth}
        categories={data.categories}
        goto={goto}
        label={rangeLabel}
      />

      <section className="af-card fin-annual-filter">
        <h2>Analisar</h2>
        <div className="fin-annual-quick" role="group" aria-label="Visões rápidas">
          {topIncome.map((r) => (
            <button
              key={r.key}
              type="button"
              className={
                filter.categoryIds.length === 1 &&
                filter.categoryIds[0] === catByName.get(r.label) &&
                !filter.groupIds.length
                  ? 'is-active'
                  : ''
              }
              onClick={() => quick({ categoryIds: [catByName.get(r.label)!].filter(Boolean) })}
            >
              {r.label}
            </button>
          ))}
          {groups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={
                filter.groupIds.length === 1 && filter.groupIds[0] === g.id && !filter.categoryIds.length
                  ? 'is-active'
                  : ''
              }
              onClick={() => quick({ groupIds: [g.id] })}
            >
              {g.name}
            </button>
          ))}
          {filterActive(filter) && (
            <button type="button" className="is-clear" onClick={() => quick({})}>
              Limpar filtro
            </button>
          )}
        </div>
        <div className="fin-annual-filters">
          <label className="af-field">
            <span>Tipo</span>
            <select
              value={filter.kind}
              onChange={(e) => setF({ kind: e.target.value as AnnualFilter['kind'] })}
            >
              <option value="todos">Entradas e saídas</option>
              <option value="entrada">Só entradas</option>
              <option value="saida">Só saídas</option>
            </select>
          </label>
          <MultiPick
            label="Categorias"
            value={filter.categoryIds}
            onChange={(categoryIds) => setF({ categoryIds })}
            options={cats
              .filter((c) => filter.kind === 'todos' || c.kind === filter.kind)
              .map((c) => ({ id: c.id, label: c.name, hint: c.kind === 'entrada' ? 'entrada' : undefined }))}
          />
          <MultiPick
            label="Grupos"
            value={filter.groupIds}
            onChange={(groupIds) => setF({ groupIds })}
            options={groups.map((g) => ({ id: g.id, label: g.name }))}
          />
          <MultiPick
            label="Contas e cartões"
            value={filter.accountIds}
            onChange={(accountIds) => setF({ accountIds })}
            options={accounts.map((a) => ({
              id: a.id,
              label: a.name,
              hint: a.kind === 'cartao' ? 'cartão' : undefined,
            }))}
          />
          <label className="af-field">
            <span>Texto na descrição</span>
            <input
              value={filter.text}
              onChange={(e) => setF({ text: e.target.value })}
              placeholder="ex.: tráfego, Canon, aluguel"
            />
          </label>
        </div>

        {filterActive(filter) ? (
          <div className="fin-annual-result">
            <div className="fin-kpis">
              <Kpi
                label={selKind === 'entrada' ? 'Entrou' : selKind === 'saida' ? 'Saiu' : 'Total'}
                value={brl(summary.total)}
                sub={
                  prevSel && prevSel.total
                    ? `${pct(delta(summary.total, prevSel.total), 0)} vs ${y - 1} (${brl(prevSel.total)})`
                    : `${pct(t.revenue ? summary.total / t.revenue : null)} do faturamento`
                }
                tone={selKind === 'entrada' ? 'ok' : undefined}
              />
              {selKind === 'entrada' ? (
                <Kpi
                  label="Vendas"
                  value={String(summary.sales)}
                  sub={`${summary.count} lançamento(s) · parcelas contam 1 venda`}
                />
              ) : (
                <Kpi
                  label="Lançamentos"
                  value={String(summary.count)}
                  sub={`em ${summary.activeMonths} de ${months} meses`}
                />
              )}
              {selKind === 'entrada' ? (
                <Kpi
                  label="Ticket médio"
                  value={summary.avgTicket != null ? brl(summary.avgTicket) : '—'}
                  sub="por venda"
                />
              ) : (
                <Kpi
                  label="% do faturamento"
                  value={pct(t.revenue ? summary.total / t.revenue : null)}
                  sub={rangeLabel}
                />
              )}
              <Kpi
                label="Média por mês"
                value={brl(summary.avgMonth)}
                sub={elapsed < months ? `nos ${elapsed} meses que já passaram` : `${months} mes(es)`}
              />
            </div>
            <MonthBars a={summary.byMonth} from={filter.fromMonth} to={filter.toMonth} labelA="total" />
            <button type="button" className="link-button" onClick={() => setShowLines((v) => !v)}>
              {showLines ? 'Esconder os lançamentos' : `Ver os ${selected.length} lançamento(s)`}
            </button>
            {showLines && (
              <div className="fin-scroll">
                <table className="data-table fin-annual-lines">
                  <thead>
                    <tr>
                      <th>Data</th>
                      <th>Descrição</th>
                      <th>Categoria</th>
                      <th className="num">Valor</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.map((l) => (
                      <tr key={l.id} className={l.kind === 'entrada' ? 'is-in' : ''}>
                        <td>{dateBr(l.date)}</td>
                        <td>
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => openLine(l)}
                            title="Abrir o lançamento"
                          >
                            {l.description}
                          </button>
                          {l.fromCard && <small className="muted"> · cartão</small>}
                          {!l.done && <small className="muted"> · previsto</small>}
                        </td>
                        <td>{l.label}</td>
                        <td className="num">{brl(l.kind === 'entrada' ? l.cents : -l.cents)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          <p className="muted">
            Escolha uma visão rápida ou monte o filtro: “quantos contratos de Consulting entraram”, “quanto
            foi de mão de obra”, “quanto investi em marketing”. Clique numa linha do demonstrativo abaixo para
            analisá-la.
          </p>
        )}
      </section>

      <section className="af-card">
        <div className="fin-card-head">
          <h2>Demonstrativo de {rangeLabel}</h2>
          <span className="muted">
            {realized ? 'Só o realizado' : 'Inclui o previsto'} · pelo caixa · cartão pelos itens da fatura
          </span>
        </div>
        <div className="fin-scroll">
          <table className="data-table fin-dre">
            <thead>
              <tr>
                <th>Linha</th>
                {Array.from({ length: months }, (_, i) => (
                  <th key={i} className="num">
                    {monthShort(filter.fromMonth + i)}
                  </th>
                ))}
                <th className="num">Total</th>
                <th className="num">% fat.</th>
              </tr>
            </thead>
            <tbody>
              {matrix.map((r) => {
                const catId = r.categoryLabel ? catByName.get(r.categoryLabel) : undefined
                const clickable = r.level === 'item' && (r.groupId || catId)
                return (
                  <tr key={r.key} className={`is-${r.level} is-${r.kind}`}>
                    <th scope="row">
                      {clickable ? (
                        <button
                          type="button"
                          className="link-button"
                          onClick={() => {
                            quick(r.groupId ? { groupIds: [r.groupId] } : { categoryIds: [catId!] })
                            setShowLines(false)
                          }}
                        >
                          {r.label}
                        </button>
                      ) : (
                        r.label
                      )}
                      {r.groupId && <small className="muted"> · grupo</small>}
                    </th>
                    {r.months.slice(filter.fromMonth, filter.toMonth + 1).map((v, i) => (
                      <td key={i} className={`num ${v < 0 ? 'is-neg' : ''}`}>
                        {v ? brl(v) : '—'}
                      </td>
                    ))}
                    <td className={`num ${r.total < 0 ? 'is-neg' : ''}`}>
                      <b>{brl(r.total)}</b>
                    </td>
                    <td className="num">{pct(r.share)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="af-card fin-insights">
        <div className="fin-card-head">
          <h2>Análise com IA</h2>
          <span className="muted">Vão só os números somados (sem nomes de clientes)</span>
        </div>
        <div className="fin-insights-ask">
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value.slice(0, 300))}
            placeholder="Pergunta opcional: vale a pena aumentar o investimento em marketing?"
            aria-label="Pergunta para a IA"
          />
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={aiBusy || !inRange.length}
            onClick={askAi}
          >
            {aiBusy ? 'Analisando…' : 'Analisar com IA'}
          </button>
        </div>
        {aiError && <p className="form-alert form-alert--error">{aiError}</p>}
        {ai && (
          <div className="fin-insights-out">
            {ai.summary && <p className="fin-insights-summary">{ai.summary}</p>}
            <ul>
              {ai.insights.map((i, k) => (
                <li key={k} className={`is-${i.kind}`}>
                  <small>{INSIGHT_LABEL[i.kind]}</small>
                  <b>{i.title}</b>
                  <p>{i.detail}</p>
                  {i.action && <p className="fin-insights-action">→ {i.action}</p>}
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>

      <GroupsEditor groups={groups} ctx={ctx} onSaved={reloadGroups} />
    </div>
  )
}
