import { useMemo, useState } from 'react'
import { useRun } from './use-run'
import {
  brl,
  dateBr,
  mkYm,
  monthEntries,
  monthName,
  monthShort,
  parseYm,
  revenueOf,
  todayIso,
  ymOf,
} from '../domain/finance'
import {
  NATURE_LABEL,
  breakEven,
  classifiedShare,
  costRows,
  costSplit,
  fixedForecast,
  lookupFor,
  type CostNature,
  type CostRow,
} from '../domain/costs'
import { Kpi, type Ctx } from './shared'
import { useFinance } from './finance-context'

type Draft = { nature: CostNature | null; pct: number }
type Filter = 'todas' | 'sem' | CostNature
const PAGE = 60
const NATURES: CostNature[] = ['fixo', 'variavel', 'misto']
const pctText = (x: number) => `${Math.round(x * 100)}%`

/**
 * Custos: o custo fixo da empresa (realizado e previsto), o ponto de equilíbrio e a classificação das contas de custo
 * (fixo, variável, misto). A classificação é por conta (o nome do gasto) e vale para todos os lançamentos dele.
 */
export function Costs({ data, ym, canEdit, notify, reload, setMonth }: Ctx) {
  const { y } = parseYm(ym)
  const nowYm = ymOf(todayIso())
  const lk = useMemo(() => lookupFor(data), [data])
  const rows = useMemo(() => costRows(data, nowYm), [data, nowYm])
  const share = useMemo(() => classifiedShare(rows), [rows])
  const split = useMemo(() => costSplit(data, ym, lk), [data, ym, lk])
  const forecast = useMemo(() => fixedForecast(data, ym, nowYm, lk), [data, ym, nowYm, lk])
  const be = useMemo(() => breakEven(data, ym, nowYm, lk), [data, ym, nowYm, lk])
  const future = ym >= nowYm
  const revenue = revenueOf(
    monthEntries(data, ym).filter((e) => e.kind === 'entrada'),
    data.categories,
  )
  const fixedTotal = forecast.launched + forecast.estimated
  const monthsTable = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => {
        const k = mkYm(y, i)
        const s = costSplit(data, k, lk)
        const f = fixedForecast(data, k, nowYm, lk)
        return { ym: k, i, ...s, estimated: f.estimated }
      }),
    [data, y, nowYm, lk],
  )
  const yearFixed = monthsTable.reduce((a, r) => a + r.fixed + r.estimated, 0)

  return (
    <div className="fin-costs">
      <p className="fin-hint">
        Custo fixo da empresa, mês a mês. A classificação é por <b>conta</b> (o nome do gasto, ex.: Aluguel,
        Adobe): você classifica uma vez e vale para todos os lançamentos dele, passados e futuros. Compra
        pessoal no cartão não entra. Nada muda nos lançamentos nem nos saldos.
      </p>

      <div className="fin-kpis">
        <Kpi
          label={
            future
              ? `Custo fixo previsto · ${monthName(parseYm(ym).m)}`
              : `Custo fixo · ${monthName(parseYm(ym).m)}`
          }
          value={brl(fixedTotal)}
          sub={
            future
              ? `${brl(forecast.launched)} já lançado + ${brl(forecast.estimated)} estimado (contas que se repetem)`
              : `${pctText(split.total ? split.fixed / split.total : 0)} dos custos do mês`
          }
        />
        <Kpi
          label="Ponto de equilíbrio do mês"
          value={be.ok ? brl(be.needed) : '—'}
          tone={be.ok && revenue >= be.needed ? 'ok' : undefined}
          sub={
            be.ok
              ? `Faturado: ${brl(revenue)} (${pctText(be.needed ? revenue / be.needed : 0)}) · margem ${pctText(be.margin)}`
              : be.reason
          }
        />
        <Kpi
          label="Custo fixo no ano"
          value={brl(yearFixed)}
          sub={`${y}: realizado${monthsTable.some((r) => r.estimated > 0) ? ' + previsto dos meses que faltam' : ''}`}
        />
        <Kpi
          label="Contas classificadas"
          value={`${share.classified} de ${share.accounts}`}
          tone={share.classified === share.accounts && share.accounts > 0 ? 'ok' : 'danger'}
          sub={
            share.unclassifiedTotal > 0
              ? `Faltam ${brl(share.unclassifiedTotal)} em gastos sem natureza`
              : 'Tudo classificado'
          }
        />
      </div>

      {be.ok && be.unclassified > 0 && (
        <p className="form-alert form-alert--warn" role="status">
          Há {brl(be.unclassified)} sem classificação nos meses usados no cálculo. Enquanto isso não for
          classificado, o custo fixo e o ponto de equilíbrio podem estar menores que o real.
        </p>
      )}

      <section className="fin-card" aria-label="Custos por mês">
        <div className="fin-card-head">
          <h3>{y}: fixo × variável por mês</h3>
        </div>
        <div className="fin-cost-table" role="table" aria-label="Custos por mês">
          <div className="fin-cost-row fin-cost-row--head" role="row">
            <span role="columnheader">Mês</span>
            <span role="columnheader">Fixo</span>
            <span role="columnheader">Variável</span>
            <span role="columnheader">Sem classificação</span>
            <span role="columnheader">Total</span>
            <span role="columnheader">% fixo</span>
          </div>
          {monthsTable.map((r) => {
            const fixed = r.fixed + r.estimated
            const total = r.total + r.estimated
            return (
              <button
                key={r.ym}
                type="button"
                role="row"
                className={`fin-cost-row${r.ym === ym ? ' is-active' : ''}${r.ym > nowYm ? ' is-future' : ''}`}
                onClick={() => setMonth(r.ym)}
                aria-pressed={r.ym === ym}
              >
                <span role="cell">
                  {monthShort(r.i)}
                  {r.ym === nowYm ? ' · hoje' : ''}
                </span>
                <span role="cell">
                  <b>{brl(fixed)}</b>
                  {r.estimated > 0 && <small> (est. {brl(r.estimated)})</small>}
                </span>
                <span role="cell">{brl(r.variable)}</span>
                <span role="cell" className={r.unclassified > 0 ? 'is-warn' : ''}>
                  {brl(r.unclassified)}
                </span>
                <span role="cell">{brl(total)}</span>
                <span role="cell">{total && r.ym <= nowYm ? pctText(fixed / total) : '—'}</span>
              </button>
            )
          })}
        </div>
        <p className="fin-hint">
          Clique num mês para ver o detalhe acima. Meses de hoje em diante somam o que já está lançado
          (inclusive a pagar) com a estimativa das contas fixas que se repetem.
        </p>
      </section>

      {future && forecast.items.length > 0 && (
        <section className="fin-card" aria-label="Estimativa de contas fixas">
          <div className="fin-card-head">
            <h3>Ainda não lançado em {monthName(parseYm(ym).m)} (estimativa)</h3>
          </div>
          <p className="fin-hint">
            Contas fixas que apareceram em pelo menos 2 dos 3 últimos meses fechados e ainda não têm
            lançamento neste mês. Valor = média desses meses.
          </p>
          <ul className="fin-cost-est">
            {forecast.items.map((i) => (
              <li key={i.key}>
                <span>{i.name}</span>
                <b>{brl(i.cents)}</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <Classify rows={rows} share={share} canEdit={canEdit} notify={notify} reload={reload} />
      <CategoryDefaults data={data} canEdit={canEdit} notify={notify} reload={reload} />
    </div>
  )
}

function Classify({
  rows,
  share,
  canEdit,
  notify,
  reload,
}: {
  rows: CostRow[]
  share: ReturnType<typeof classifiedShare>
  canEdit: boolean
  notify: Ctx['notify']
  reload: () => void
}) {
  const fin = useFinance()
  const { busy, run } = useRun(notify, reload)
  const [filter, setFilter] = useState<Filter>('sem')
  const [q, setQ] = useState('')
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [bulk, setBulk] = useState<Draft>({ nature: 'fixo', pct: 50 })
  const [limit, setLimit] = useState(PAGE)

  const cur = (r: CostRow): Draft =>
    drafts[r.key] ?? { nature: r.nature, pct: r.fixed_bps != null ? Math.round(r.fixed_bps / 100) : 50 }
  const fold = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  const shown = useMemo(() => {
    const t = fold(q.trim())
    // Filtra pelo que já está SALVO: a linha que você acabou de mexer (e ainda não salvou) não some da lista no meio da edição.
    return rows.filter((r) => {
      const nat = r.nature
      if (filter === 'sem' && nat) return false
      if (filter !== 'todas' && filter !== 'sem' && nat !== filter) return false
      return !t || fold(`${r.name} ${r.examples.join(' ')} ${r.categories.join(' ')}`).includes(t)
    })
  }, [rows, filter, q])
  const page = shown.slice(0, limit)
  const dirty = Object.keys(drafts).length

  const setDraft = (r: CostRow, patch: Partial<Draft>) =>
    setDrafts((d) => ({ ...d, [r.key]: { ...cur(r), ...patch } }))
  const toggle = (key: string) =>
    setPicked((p) => {
      const n = new Set(p)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })
  const pickAllShown = () =>
    setPicked((p) => (shown.every((r) => p.has(r.key)) ? new Set() : new Set(shown.map((r) => r.key))))
  const applyBulk = () => {
    setDrafts((d) => {
      const n = { ...d }
      for (const r of rows) if (picked.has(r.key)) n[r.key] = { nature: bulk.nature, pct: bulk.pct }
      return n
    })
    setPicked(new Set())
  }
  async function save() {
    const byKey = new Map(rows.map((r) => [r.key, r]))
    const toSave: { key: string; name: string; nature: CostNature; fixed_bps: number | null }[] = []
    const toClear: string[] = []
    for (const [key, d] of Object.entries(drafts)) {
      const r = byKey.get(key)
      if (!r) continue
      if (d.nature)
        toSave.push({
          key,
          name: r.name,
          nature: d.nature,
          fixed_bps: d.nature === 'misto' ? Math.round(d.pct * 100) : null,
        })
      else if (r.source === 'conta') toClear.push(key)
    }
    const ok = await run(
      async () => {
        await fin.saveCostAccounts(toSave)
        await fin.clearCostAccounts(toClear)
      },
      `${toSave.length + toClear.length} conta${toSave.length + toClear.length === 1 ? '' : 's'} atualizada${toSave.length + toClear.length === 1 ? '' : 's'}.`,
    )
    if (ok) setDrafts({})
  }
  const pickedCount = picked.size

  return (
    <section className="fin-card" aria-label="Classificar contas de custo">
      <div className="fin-card-head">
        <h3>Classificar contas</h3>
        <span className="muted">
          {share.classified} de {share.accounts} contas · {pctText(share.pctValue)} do valor
        </span>
      </div>
      <div
        className="fin-cost-progress"
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(share.pctValue * 100)}
        aria-label="Valor já classificado"
      >
        <div style={{ width: `${share.pctValue * 100}%` }} />
      </div>
      <p className="fin-hint">
        Cada linha é um gasto (nomes parecidos, com data ou parcela diferente, ficam juntos). Classifique as
        maiores primeiro. <b>Misto</b> = parte fixa e parte que varia (ex.: energia): informe a % fixa; o
        resto conta como variável. “Pela categoria” = herdou a natureza padrão da categoria; ao escolher aqui,
        vale a da conta.
      </p>

      <div className="fin-filters">
        <div className="tabs" role="group" aria-label="Mostrar">
          {(
            [
              ['sem', 'Sem classificação'],
              ['todas', 'Todas'],
              ['fixo', 'Fixo'],
              ['variavel', 'Variável'],
              ['misto', 'Misto'],
            ] as [Filter, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              aria-pressed={filter === k}
              className={filter === k ? 'is-active' : ''}
              onClick={() => {
                setFilter(k)
                setLimit(PAGE)
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={q}
          onChange={(e) => {
            setQ(e.target.value)
            setLimit(PAGE)
          }}
          placeholder="Buscar conta, exemplo ou categoria…"
          aria-label="Buscar conta"
        />
      </div>

      {canEdit && (pickedCount > 0 || dirty > 0) && (
        <div className="fin-cost-bar" role="region" aria-label="Ações em lote">
          {pickedCount > 0 && (
            <span className="fin-cost-bulk">
              <b>
                {pickedCount} selecionada{pickedCount === 1 ? '' : 's'}
              </b>
              <select
                value={bulk.nature ?? 'fixo'}
                aria-label="Natureza para as selecionadas"
                onChange={(e) => setBulk({ ...bulk, nature: e.target.value as CostNature })}
              >
                {NATURES.map((n) => (
                  <option key={n} value={n}>
                    {NATURE_LABEL[n]}
                  </option>
                ))}
              </select>
              {bulk.nature === 'misto' && (
                <label className="fin-cost-pct">
                  % fixo{' '}
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={bulk.pct}
                    aria-label="Percentual fixo das selecionadas"
                    onChange={(e) =>
                      setBulk({ ...bulk, pct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                    }
                  />
                </label>
              )}
              <button type="button" className="btn btn-ghost btn-sm" onClick={applyBulk}>
                Aplicar às selecionadas
              </button>
            </span>
          )}
          {dirty > 0 && (
            <span className="fin-cost-save">
              <b>
                {dirty} alteraç{dirty === 1 ? 'ão não salva' : 'ões não salvas'}
              </b>
              <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={save}>
                {busy ? 'Salvando…' : 'Salvar'}
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={busy}
                onClick={() => setDrafts({})}
              >
                Descartar
              </button>
            </span>
          )}
        </div>
      )}

      {shown.length === 0 ? (
        <p className="muted fin-empty-line">
          {rows.length === 0
            ? 'Ainda não há custos lançados.'
            : filter === 'sem' && !q
              ? 'Todas as contas estão classificadas.'
              : 'Nenhuma conta com esse filtro.'}
        </p>
      ) : (
        <div className="fin-cost-list" role="table" aria-label="Contas de custo">
          <div className="fin-cost-acc fin-cost-acc--head" role="row">
            {canEdit ? (
              <input
                type="checkbox"
                aria-label="Selecionar todas as exibidas"
                checked={shown.length > 0 && shown.every((r) => picked.has(r.key))}
                onChange={pickAllShown}
              />
            ) : (
              <span />
            )}
            <span role="columnheader">Conta</span>
            <span role="columnheader">Lanç.</span>
            <span role="columnheader">Total</span>
            <span role="columnheader">Natureza</span>
          </div>
          {page.map((r) => {
            const d = cur(r)
            const changed = !!drafts[r.key]
            return (
              <div
                key={r.key}
                role="row"
                className={`fin-cost-acc${changed ? ' is-changed' : ''}`}
                data-key={r.key}
              >
                {canEdit ? (
                  <input
                    type="checkbox"
                    aria-label={`Selecionar ${r.name}`}
                    checked={picked.has(r.key)}
                    onChange={() => toggle(r.key)}
                  />
                ) : (
                  <span />
                )}
                <span role="cell" className="fin-cost-name">
                  <b>{r.name}</b>
                  <small>
                    {r.categories.join(', ') || 'Sem categoria'}
                    {r.examples.length > 1 ? ` · ex.: ${r.examples.slice(1).join('; ')}` : ''} · último{' '}
                    {dateBr(r.last)}
                  </small>
                </span>
                <span role="cell">{r.count}</span>
                <span role="cell">
                  <b>{brl(r.total)}</b>
                </span>
                <span role="cell" className="fin-cost-nature">
                  <select
                    value={d.nature ?? ''}
                    disabled={!canEdit}
                    aria-label={`Natureza de ${r.name}`}
                    onChange={(e) => setDraft(r, { nature: (e.target.value || null) as CostNature | null })}
                  >
                    <option value="">Sem classificação</option>
                    {NATURES.map((n) => (
                      <option key={n} value={n}>
                        {NATURE_LABEL[n]}
                      </option>
                    ))}
                  </select>
                  {d.nature === 'misto' && (
                    <label className="fin-cost-pct">
                      % fixo{' '}
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={d.pct}
                        disabled={!canEdit}
                        aria-label={`Percentual fixo de ${r.name}`}
                        onChange={(e) =>
                          setDraft(r, { pct: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })
                        }
                      />
                    </label>
                  )}
                  {!changed && r.source === 'categoria' && <small className="muted">pela categoria</small>}
                </span>
              </div>
            )
          })}
          {shown.length > page.length && (
            <button type="button" className="link-button" onClick={() => setLimit((l) => l + PAGE)}>
              Mostrar mais ({shown.length - page.length} restantes)
            </button>
          )}
        </div>
      )}
    </section>
  )
}

/** Natureza padrão por categoria: vale para as contas que não têm classificação própria. */
function CategoryDefaults({
  data,
  canEdit,
  notify,
  reload,
}: {
  data: Ctx['data']
  canEdit: boolean
  notify: Ctx['notify']
  reload: () => void
}) {
  const fin = useFinance()
  const { run } = useRun(notify, reload)
  const cats = data.categories.filter((c) => c.kind === 'saida' && !c.archived_at && !c.settles_card)
  if (!cats.length) return null
  return (
    <details className="fin-card fin-cost-cats">
      <summary>
        Natureza padrão por categoria ({cats.filter((c) => c.cost_nature).length} de {cats.length} definidas)
      </summary>
      <p className="fin-hint">
        Atalho para categorias que são sempre de um tipo (ex.: Salário = fixo). Vale para as contas daquela
        categoria que você não classificou. A classificação da conta sempre vence.
      </p>
      <ul>
        {cats.map((c) => (
          <li key={c.id}>
            <span>{c.name}</span>
            <select
              value={c.cost_nature ?? ''}
              disabled={!canEdit}
              aria-label={`Natureza padrão de ${c.name}`}
              onChange={(e) =>
                void run(
                  () =>
                    fin.setCategoryCostNature(
                      c.id,
                      (e.target.value || null) as CostNature | null,
                      c.cost_fixed_bps ?? 5000,
                    ),
                  'Categoria atualizada.',
                )
              }
            >
              <option value="">Sem padrão</option>
              {NATURES.map((n) => (
                <option key={n} value={n}>
                  {NATURE_LABEL[n]}
                </option>
              ))}
            </select>
            {c.cost_nature === 'misto' && (
              <label className="fin-cost-pct">
                % fixo{' '}
                <input
                  type="number"
                  min={0}
                  max={100}
                  defaultValue={Math.round((c.cost_fixed_bps ?? 5000) / 100)}
                  disabled={!canEdit}
                  aria-label={`Percentual fixo de ${c.name}`}
                  onBlur={(e) =>
                    void run(
                      () =>
                        fin.setCategoryCostNature(
                          c.id,
                          'misto',
                          Math.round(Math.max(0, Math.min(100, Number(e.target.value) || 0)) * 100),
                        ),
                      'Categoria atualizada.',
                    )
                  }
                />
              </label>
            )}
          </li>
        ))}
      </ul>
    </details>
  )
}
