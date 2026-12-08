import { useRef, useState } from 'react'
import {
  brl,
  monthEntries,
  monthName,
  moneyField,
  parseMoney,
  parseYm,
  revenueOf,
  ymOf,
} from '../domain/finance'
import { useRun } from './use-run'
import { Drawer, Field, Kpi, type Ctx } from './shared'
import { confirmDelete } from './confirm'
import { TaxCard } from './TaxCard'
import { ANNEX_LABEL, TAX_REGIME_LABEL, type SimplesAnnex, type TaxRegime } from '../domain/tax'
import { useFinance } from './finance-context'

export function Goals({ data, ym, canEdit, notify, reload }: Ctx) {
  const fin = useFinance()
  const { y, m } = parseYm(ym)
  const s = data.settings
  const { run } = useRun(notify, reload)
  const [editGoals, setEditGoals] = useState(false)
  const [mixEdit, setMixEdit] = useState<{ id?: string; name: string; unit_cents: number } | null>(null)
  const [opexEdit, setOpexEdit] = useState<{ id?: string; label: string; amount_cents: number } | null>(null)

  const entries = monthEntries(data, ym)
  const fat = revenueOf(entries, data.categories)
  const pct = s.revenue_goal_cents ? Math.round((fat / s.revenue_goal_cents) * 100) : 0
  const funded = data.moves
    .filter(
      (x) =>
        ymOf(x.move_date) === ym && x.amount_cents > 0 && x.status === 'aplicado' && x.kind === 'movimento',
    )
    .reduce((a, x) => a + x.amount_cents, 0)
  const expense = entries.filter((e) => e.kind === 'saida').reduce((a, e) => a + e.amount_cents, 0)
  const ytdEntries = data.entries.filter(
    (e) =>
      e.entry_date >= `${y}-01-01` &&
      e.entry_date <= `${ym}-31` &&
      data.accounts.find((a) => a.id === e.account_id)?.kind === 'conta',
  )
  const ytd = revenueOf(ytdEntries, data.categories)

  const mix = data.mixItems.filter((i) => !i.archived_at)
  // A quantidade muda na hora na tela e é gravada pouco depois do último clique — cliques rápidos não se perdem.
  const [local, setLocal] = useState<Record<string, number>>({})
  const timers = useRef<Record<string, ReturnType<typeof setTimeout>>>({})
  const qty = (id: string) =>
    local[`${ym}:${id}`] ?? data.mixPlan.find((p) => p.month === `${ym}-01` && p.item_id === id)?.qty ?? 0
  function step(id: string, delta: number) {
    const key = `${ym}:${id}`
    const next = Math.max(0, qty(id) + delta)
    setLocal((l) => ({ ...l, [key]: next }))
    clearTimeout(timers.current[key])
    timers.current[key] = setTimeout(() => {
      fin
        .setMixQty(ym, id, next)
        .then(() => reload())
        .catch((e) =>
          notify('error', e instanceof Error ? e.message : 'Não foi possível salvar a quantidade.'),
        )
        .finally(() =>
          setLocal((l) => {
            const n = { ...l }
            delete n[key]
            return n
          }),
        )
    }, 350)
  }
  const mixTotal = mix.reduce((a, i) => a + i.unit_cents * qty(i.id), 0)
  const opexTotal = data.opex.reduce((a, o) => a + o.amount_cents, 0)

  return (
    <>
      <section className="fin-split">
        <div className="fin-goal">
          <div className="fin-goal-head">
            <small>META DE FATURAMENTO · {monthName(m).toUpperCase()}</small>
            {canEdit && (
              <button type="button" className="link-button" onClick={() => setEditGoals(true)}>
                Editar metas
              </button>
            )}
          </div>
          {s.revenue_goal_cents ? (
            <>
              <div className="fin-goal-big">
                <strong>{pct}%</strong>
                <span>
                  {brl(fat)} de {brl(s.revenue_goal_cents)} faturados em {monthName(m)}
                </span>
              </div>
              <div className="fin-goal-track">
                <i style={{ width: `${Math.min(100, (fat / s.revenue_goal_cents) * 100)}%` }} />
                {s.break_even_cents > 0 && (
                  <b
                    style={{ left: `${Math.min(100, (s.break_even_cents / s.revenue_goal_cents) * 100)}%` }}
                    title="Ponto de equilíbrio"
                  />
                )}
              </div>
            </>
          ) : (
            <p className="fin-goal-empty">
              Defina a meta de faturamento do mês para acompanhar o progresso.
              {canEdit ? '' : ' Peça a quem edita Finanças.'}
            </p>
          )}
          <div className="fin-goal-stats">
            <div>
              <span>Ponto de equilíbrio</span>
              <b>{s.break_even_cents ? brl(s.break_even_cents) : '—'}</b>
            </div>
            <div>
              <span>Falta para a meta</span>
              <b>{s.revenue_goal_cents ? brl(Math.max(0, s.revenue_goal_cents - fat)) : '—'}</b>
            </div>
            <div>
              <span>Aplicação em fundos</span>
              <b>{brl(funded)}</b>
            </div>
            <div>
              <span>Resultado do mês</span>
              <b>
                {brl(
                  entries.filter((e) => e.kind === 'entrada').reduce((a, e) => a + e.amount_cents, 0) -
                    expense,
                )}
              </b>
            </div>
          </div>
        </div>

        <TaxCard data={data} ym={ym} ytd={ytd} onEdit={canEdit ? () => setEditGoals(true) : undefined} />
      </section>

      <section className="fin-pair">
        <div className="af-card">
          <div className="fin-card-head">
            <div>
              <h2>Mix de serviços para a meta</h2>
              <p className="muted">Ajuste as quantidades de {monthName(m)}.</p>
            </div>
            {canEdit && (
              <div className="fin-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => setMixEdit({ name: '', unit_cents: 0 })}
                >
                  + Serviço
                </button>
                {fin.catalogAvailable && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() =>
                      run(async () => {
                        const n = await fin.importMixFromProducts(data.mixItems)
                        notify(
                          'ok',
                          n
                            ? `${n} produto${n === 1 ? '' : 's'} do catálogo adicionado${n === 1 ? '' : 's'}.`
                            : 'Nenhum produto novo no catálogo.',
                        )
                      })
                    }
                  >
                    Trazer do catálogo
                  </button>
                )}
              </div>
            )}
          </div>
          {mix.length === 0 ? (
            <p className="muted fin-empty-line">
              Nenhum serviço no mix. Adicione os serviços que você vende e o preço de cada um.
            </p>
          ) : (
            <div className="fin-mix">
              {mix.map((i) => (
                <div key={i.id} className="fin-mix-row">
                  <span className="fin-mix-name">
                    <button
                      type="button"
                      className="fin-desc"
                      disabled={!canEdit}
                      onClick={() => setMixEdit({ id: i.id, name: i.name, unit_cents: i.unit_cents })}
                    >
                      <b>{i.name}</b>
                      <small>{brl(i.unit_cents)} un.</small>
                    </button>
                  </span>
                  <span className="fin-stepper">
                    <button
                      type="button"
                      aria-label={`Menos ${i.name}`}
                      disabled={!canEdit || qty(i.id) === 0}
                      onClick={() => step(i.id, -1)}
                    >
                      −
                    </button>
                    <b>{qty(i.id)}</b>
                    <button
                      type="button"
                      aria-label={`Mais ${i.name}`}
                      disabled={!canEdit}
                      onClick={() => step(i.id, 1)}
                    >
                      +
                    </button>
                  </span>
                  <span className="fin-amount">{brl(i.unit_cents * qty(i.id))}</span>
                </div>
              ))}
            </div>
          )}
          <div className="fin-sum">
            <span>Faturamento projetado</span>
            <b
              className={
                s.revenue_goal_cents ? (mixTotal >= s.revenue_goal_cents ? 'is-ok' : 'is-danger') : ''
              }
            >
              {brl(mixTotal)}
            </b>
          </div>
          {s.revenue_goal_cents > 0 && mixTotal < s.revenue_goal_cents && mix.length > 0 && (
            <p className="af-hint">Faltam {brl(s.revenue_goal_cents - mixTotal)} para a meta.</p>
          )}
        </div>

        <div className="af-card">
          <div className="fin-card-head">
            <h2>Custo operacional mensal</h2>
            {canEdit && (
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setOpexEdit({ label: '', amount_cents: 0 })}
              >
                + Custo
              </button>
            )}
          </div>
          {data.opex.length === 0 ? (
            <p className="muted fin-empty-line">
              Liste os custos que se repetem todo mês (salários, pró-labore, infraestrutura…).
            </p>
          ) : (
            <div className="fin-mix">
              {data.opex.map((o) => (
                <div key={o.id} className="fin-mix-row fin-mix-row--2">
                  <button
                    type="button"
                    className="fin-desc"
                    disabled={!canEdit}
                    onClick={() => setOpexEdit({ id: o.id, label: o.label, amount_cents: o.amount_cents })}
                  >
                    <b>{o.label}</b>
                  </button>
                  <span className="fin-amount">{brl(o.amount_cents)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="fin-sum">
            <span>Total</span>
            <b>{brl(opexTotal)}</b>
          </div>
          {s.break_even_cents > 0 && opexTotal > 0 && opexTotal > s.break_even_cents && (
            <p className="af-hint">O custo operacional está acima do ponto de equilíbrio definido.</p>
          )}
        </div>
      </section>

      <section className="fin-kpis fin-kpis--2">
        <Kpi
          label="Meta anual de faturamento"
          value={s.revenue_goal_cents ? brl(s.revenue_goal_cents * 12) : '—'}
          sub="Meta mensal × 12"
        />
        <Kpi
          label={`Faturado em ${y}`}
          value={brl(
            revenueOf(
              data.entries.filter(
                (e) =>
                  e.entry_date.startsWith(String(y)) &&
                  data.accounts.find((a) => a.id === e.account_id)?.kind === 'conta',
              ),
              data.categories,
            ),
          )}
          sub={`Janeiro a dezembro de ${y} (inclui previsto)`}
        />
      </section>

      {editGoals && <GoalsDrawer s={s} notify={notify} reload={reload} onClose={() => setEditGoals(false)} />}
      {mixEdit && (
        <ItemDrawer
          title={mixEdit.id ? 'Editar serviço' : 'Novo serviço'}
          nameLabel="Serviço"
          amountLabel="Valor unitário (R$)"
          initName={mixEdit.name}
          initCents={mixEdit.unit_cents}
          notify={notify}
          reload={reload}
          onClose={() => setMixEdit(null)}
          onSave={(n, c) => fin.saveMixItem({ id: mixEdit.id, name: n, unit_cents: c })}
          onRemove={mixEdit.id ? () => fin.setMixArchived(mixEdit.id!, true) : undefined}
          removeLabel="Arquivar"
        />
      )}
      {opexEdit && (
        <ItemDrawer
          title={opexEdit.id ? 'Editar custo' : 'Novo custo'}
          nameLabel="Descrição"
          amountLabel="Valor mensal (R$)"
          initName={opexEdit.label}
          initCents={opexEdit.amount_cents}
          notify={notify}
          reload={reload}
          onClose={() => setOpexEdit(null)}
          onSave={(n, c) => fin.saveOpex({ id: opexEdit.id, label: n, amount_cents: c })}
          onRemove={opexEdit.id ? () => fin.deleteOpex(opexEdit.id!) : undefined}
          removeLabel="Apagar"
          confirmText="este custo"
        />
      )}
    </>
  )
}

function GoalsDrawer({
  s,
  notify,
  reload,
  onClose,
}: {
  s: Ctx['data']['settings']
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const [goal, setGoal] = useState(moneyField(s.revenue_goal_cents))
  const [be, setBe] = useState(moneyField(s.break_even_cents))
  const [mei, setMei] = useState(moneyField(s.mei_limit_cents))
  const [regime, setRegime] = useState<TaxRegime>(s.tax_regime)
  const [annex, setAnnex] = useState<SimplesAnnex>(s.simples_annex)
  const [start, setStart] = useState(s.activity_start ?? '')
  const [rate, setRate] = useState(
    s.simples_rate_bps != null ? String(s.simples_rate_bps / 100).replace('.', ',') : '',
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, run } = useRun(notify, reload)
  async function submit() {
    const e: Record<string, string> = {}
    const parse = (v: string, k: string) => {
      if (!v.trim()) return 0
      const c = parseMoney(v)
      if (c === null || c < 0) {
        e[k] = 'Valor inválido. Use algo como 38.400,00.'
        return 0
      }
      return c
    }
    const g = parse(goal, 'goal'),
      b = parse(be, 'be'),
      m = parse(mei, 'mei')
    // Alíquota informada: "6,72" → 672 pontos-base; vazio = calcular pela tabela.
    const rateNum = rate.trim() ? Number(rate.replace(',', '.')) : null
    if (rateNum !== null && !(rateNum > 0 && rateNum <= 100))
      e.rate = 'Informe a alíquota em %, por exemplo 6,72.'
    setErrors(e)
    if (Object.keys(e).length) return
    if (
      await run(
        () =>
          fin.saveSettings({
            revenue_goal_cents: g,
            break_even_cents: b,
            mei_limit_cents: m,
            tax_regime: regime,
            simples_annex: annex,
            activity_start: start || null,
            simples_rate_bps: rateNum === null ? null : Math.round(rateNum * 100),
          }),
        'Metas salvas.',
      )
    )
      onClose()
  }
  return (
    <Drawer
      title="Metas e regime tributário"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      }
    >
      <Field label="Meta de faturamento mensal (R$)" error={errors.goal}>
        <input
          inputMode="decimal"
          value={goal}
          onChange={(e) => setGoal(e.target.value)}
          placeholder="0,00"
        />
      </Field>
      <Field
        label="Ponto de equilíbrio mensal (R$)"
        error={errors.be}
        hint="Quanto precisa entrar por mês para cobrir os custos."
      >
        <input inputMode="decimal" value={be} onChange={(e) => setBe(e.target.value)} placeholder="0,00" />
      </Field>
      <Field label="Regime tributário">
        <select value={regime} onChange={(e) => setRegime(e.target.value as TaxRegime)}>
          {(Object.keys(TAX_REGIME_LABEL) as TaxRegime[]).map((k) => (
            <option key={k} value={k}>
              {TAX_REGIME_LABEL[k]}
            </option>
          ))}
        </select>
      </Field>
      {regime === 'simples' && (
        <>
          <Field
            label="Anexo"
            hint="Consultoria e desenvolvimento em TI (CNAE 6204-0/00, 6201-5/01…): Anexo V, ou III com Fator R de 28% ou mais."
          >
            <select value={annex} onChange={(e) => setAnnex(e.target.value as SimplesAnnex)}>
              {(Object.keys(ANNEX_LABEL) as SimplesAnnex[]).map((k) => (
                <option key={k} value={k}>
                  {ANNEX_LABEL[k]}
                </option>
              ))}
            </select>
          </Field>
          <Field
            label="Início das atividades"
            hint="Nos primeiros 12 meses a receita bruta é proporcionalizada. Sem data, vale o mês da primeira receita lançada."
          >
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field
            label="Alíquota efetiva informada pelo contador (%)"
            error={errors.rate}
            hint="Opcional. Preenchida, vale no lugar do cálculo pela tabela."
          >
            <input
              inputMode="decimal"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              placeholder="ex.: 6,72"
            />
          </Field>
        </>
      )}
      {regime === 'mei' && (
        <Field label="Limite anual do MEI (R$)" error={errors.mei} hint="Deixe 0 para não acompanhar.">
          <input inputMode="decimal" value={mei} onChange={(e) => setMei(e.target.value)} />
        </Field>
      )}
    </Drawer>
  )
}

function ItemDrawer({
  title,
  nameLabel,
  amountLabel,
  initName,
  initCents,
  onSave,
  onRemove,
  removeLabel,
  confirmText,
  notify,
  reload,
  onClose,
}: {
  title: string
  nameLabel: string
  amountLabel: string
  initName: string
  initCents: number
  onSave: (name: string, cents: number) => Promise<void>
  onRemove?: () => Promise<void>
  removeLabel: string
  confirmText?: string
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const [name, setName] = useState(initName)
  const [amount, setAmount] = useState(moneyField(initCents))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, run } = useRun(notify, reload)
  async function submit() {
    const e: Record<string, string> = {}
    const c = amount.trim() ? parseMoney(amount) : null
    if (!name.trim()) e.name = 'Preencha o nome.'
    if (c === null || c < 0) e.amount = 'Informe o valor (ex.: 1.650,00).'
    setErrors(e)
    if (Object.keys(e).length) return
    if (await run(() => onSave(name, c!), 'Salvo.')) onClose()
  }
  return (
    <Drawer
      title={title}
      onClose={onClose}
      footer={
        <>
          {onRemove && (
            <button
              type="button"
              className="btn btn-ghost btn-sm fin-danger-btn"
              disabled={busy}
              onClick={async () => {
                if ((!confirmText || confirmDelete(confirmText)) && (await run(onRemove, 'Feito.'))) onClose()
              }}
            >
              {removeLabel}
            </button>
          )}
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
            {busy ? 'Salvando…' : 'Salvar'}
          </button>
        </>
      }
    >
      <Field label={nameLabel} required error={errors.name}>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={amountLabel} required error={errors.amount}>
        <input
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="0,00"
        />
      </Field>
    </Drawer>
  )
}
