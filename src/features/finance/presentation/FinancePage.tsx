import { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAccess } from '@/features/access-control'
import {
  mkYm,
  monthName,
  monthShort,
  parseYm,
  todayIso,
  type FinData,
  type FinEntry,
} from '../domain/finance'
import { Annual } from './Annual'
import { Cards } from './Cards'
import { Costs } from './Costs'
import { EntryDrawer } from './EntryDrawer'
import { Entries } from './Entries'
import { Funds } from './Funds'
import { Goals } from './Goals'
import { Overview } from './Overview'
import { ProjectDrawer } from './ProjectDrawer'
import { Onboarding, Registers } from './Registers'
import { Statements } from './Statements'
import type { Ctx, EntryTarget, TabKey } from './shared'
import { useFinance } from './finance-context'

const TABS: [TabKey, string][] = [
  ['visao', 'Visão geral'],
  ['balanco', 'Balanço do ano'],
  ['lancamentos', 'Lançamentos'],
  ['extratos', 'Extratos e conciliação'],
  ['cartoes', 'Cartões'],
  ['fundos', 'Fundos e reservas'],
  ['custos', 'Custos'],
  ['metas', 'Metas'],
  ['cadastros', 'Cadastros'],
]
const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

function View() {
  const fin = useFinance()
  const { policy } = useAccess()
  const canEdit = policy.can('financas', 2)
  const [params, setParams] = useSearchParams()
  const nowYm = todayIso().slice(0, 7)
  const tab = (TABS.find(([k]) => k === params.get('aba'))?.[0] ?? 'visao') as TabKey
  const ym = MONTH_RE.test(params.get('mes') ?? '') ? params.get('mes')! : nowYm
  const { y, m } = parseYm(ym)
  const [data, setData] = useState<FinData | null>(null)
  const [version, setVersion] = useState(0)
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [entryTarget, setEntryTarget] = useState<EntryTarget | null>(null)
  const [projecting, setProjecting] = useState<FinEntry | null>(null)
  const reload = useCallback(() => setVersion((v) => v + 1), [])
  const notify = useCallback((kind: 'ok' | 'error', text: string) => setStatus({ kind, text }), [])

  useEffect(() => {
    fin
      .loadFinance()
      .then(setData)
      .catch((e) => setStatus({ kind: 'error', text: e.message }))
  }, [fin, version])
  useEffect(() => {
    if (status?.kind !== 'ok') return
    const t = setTimeout(() => setStatus(null), 4000)
    return () => clearTimeout(t)
  }, [status])

  const setParam = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(patch)) {
      if (v === null) next.delete(k)
      else next.set(k, v)
    }
    setParams(next, { replace: true })
  }
  const goto = useCallback((t: TabKey) => setParam({ aba: t === 'visao' ? null : t }), [params]) // eslint-disable-line react-hooks/exhaustive-deps
  const setMonth = (v: string) => setParam({ mes: v === nowYm ? null : v })

  const ctx: Ctx | null = data && {
    data,
    ym,
    canEdit,
    notify,
    reload,
    goto,
    setMonth,
    openEntry: (t) => setEntryTarget(t ?? {}),
  }
  const hasConta = !!data?.accounts.some((a) => a.kind === 'conta' && !a.archived_at)
  const kicker = ym > nowYm ? 'Projeção' : ym === nowYm ? 'Mês atual' : 'Mês fechado'

  return (
    <>
      <div className="admin-page-head">
        <p className="eyebrow">Financeiro</p>
        <h1>Finanças</h1>
        <p className="muted">
          Caixa da empresa: lançamentos, extratos conciliados, cartões, fundos e metas — por mês.
        </p>
      </div>
      {status && (
        <p className={`form-alert form-alert--${status.kind === 'ok' ? 'ok' : 'error'}`} role="status">
          {status.text}
        </p>
      )}

      <div className="fin-head-bar">
        <div className="fin-months" role="group" aria-label="Mês">
          <button
            type="button"
            className="fin-year"
            aria-label="Ano anterior"
            onClick={() => setMonth(mkYm(y - 1, m))}
          >
            ‹
          </button>
          <b className="fin-year-label">{y}</b>
          <button
            type="button"
            className="fin-year"
            aria-label="Próximo ano"
            onClick={() => setMonth(mkYm(y + 1, m))}
          >
            ›
          </button>
          <span className="fin-months-list">
            {Array.from({ length: 12 }, (_, i) => (
              <button
                key={i}
                type="button"
                className={`${i === m ? 'is-active' : ''} ${mkYm(y, i) > nowYm ? 'is-future' : ''}`}
                aria-pressed={i === m}
                onClick={() => setMonth(mkYm(y, i))}
                title={monthName(i)}
              >
                {monthShort(i)}
              </button>
            ))}
          </span>
        </div>
        <div className="fin-bar-actions">
          <span className="fin-kicker">
            {kicker} · {monthName(m)} {y}
          </span>
          {canEdit && hasConta && (
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setEntryTarget({})}>
              + Lançamento
            </button>
          )}
        </div>
      </div>

      <div className="tabs" role="tablist">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            className={tab === k ? 'is-active' : ''}
            onClick={() => goto(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {ctx && hasConta && ctx.data.categories.length === 0 && (
        <div className="form-alert form-alert--warn fin-missing" role="status">
          <span>
            Faltam as categorias (segmentos de entrada e tipos de custo). Sem elas não dá para salvar
            lançamentos.
          </span>
          {canEdit && (
            <span className="fin-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() =>
                  fin
                    .seedSuggestedCategories([])
                    .then(() => {
                      notify('ok', 'Categorias sugeridas adicionadas.')
                      reload()
                    })
                    .catch((e) => notify('error', e.message))
                }
              >
                Usar categorias sugeridas
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => goto('cadastros')}>
                Cadastrar manualmente
              </button>
            </span>
          )}
        </div>
      )}

      <div className="fin-panel">
        {!ctx ? (
          <p className="muted">Carregando…</p>
        ) : !hasConta && tab !== 'cadastros' ? (
          <Onboarding data={ctx.data} canEdit={canEdit} notify={notify} reload={reload} />
        ) : tab === 'visao' ? (
          <Overview {...ctx} />
        ) : tab === 'balanco' ? (
          <Annual {...ctx} />
        ) : tab === 'lancamentos' ? (
          <Entries {...ctx} />
        ) : tab === 'extratos' ? (
          <Statements {...ctx} />
        ) : tab === 'cartoes' ? (
          <Cards {...ctx} />
        ) : tab === 'fundos' ? (
          <Funds {...ctx} />
        ) : tab === 'custos' ? (
          <Costs {...ctx} />
        ) : tab === 'metas' ? (
          <Goals {...ctx} />
        ) : (
          <Registers {...ctx} />
        )}
      </div>
      {ctx && entryTarget && (
        <EntryDrawer
          data={ctx.data}
          ym={ym}
          target={entryTarget}
          notify={notify}
          reload={reload}
          goto={goto}
          onClose={() => setEntryTarget(null)}
          onProject={(e) => {
            setEntryTarget(null)
            setProjecting(e)
          }}
        />
      )}
      {ctx && projecting && (
        <ProjectDrawer
          data={ctx.data}
          entry={projecting}
          notify={notify}
          reload={reload}
          onClose={() => setProjecting(null)}
        />
      )}
    </>
  )
}

/** Finanças no painel (a rota já exige ver "financas"; editar libera as ações). */
export default function FinancePage() {
  return (
    <div className="fin-root">
      <View />
    </div>
  )
}
