import { useState } from 'react'
import {
  defaultAccountId,
  brl,
  brlK,
  dateBr,
  fundBalances,
  fundClosing,
  fundReserved,
  fundScheduled,
  monthLabel,
  ruleLabel,
  monthEntries,
  moneyField,
  parseMoney,
  todayIso,
  type FinFund,
} from '../domain/finance'
import { useRun } from './use-run'
import { Drawer, EmptyCta, Field, Kpi, type Ctx } from './shared'
import { confirmDelete } from './confirm'
import { useFinance } from './finance-context'

export function Funds({ data, ym, canEdit, notify, reload, goto }: Ctx) {
  const fin = useFinance()
  const funds = data.funds.filter((f) => !f.archived_at)
  const bal = fundBalances(data)
  const reserved = fundReserved(data)
  const toSend = funds.reduce((a, f) => a + (reserved.get(f.id) ?? 0), 0)
  const scheduled = fundScheduled(data)
  const toReceive = funds.reduce((a, f) => a + (scheduled.get(f.id) ?? 0), 0)
  const [sending, setSending] = useState(false)
  const [redeeming, setRedeeming] = useState(false)
  const [selected, setSelected] = useState<string | null>(null)
  const [editing, setEditing] = useState<FinFund | 'new' | null>(null)
  const [moving, setMoving] = useState<string | 'any' | null>(null)
  const [showAll, setShowAll] = useState(false)
  const { run } = useRun(notify, reload)

  const total = funds.reduce((a, f) => a + (bal.get(f.id) ?? 0), 0)
  const target = funds.reduce((a, f) => a + f.target_cents, 0)
  const names = new Map(data.funds.map((f) => [f.id, f]))
  const contas = data.accounts.filter((a) => a.kind === 'conta' && !a.archived_at)
  const moves = data.moves.filter((m) => !selected || m.fund_id === selected)
  const shownMoves = showAll ? moves : moves.slice(0, 10)

  return (
    <>
      {funds.length === 0 ? (
        <EmptyCta
          title="Nenhum fundo ainda"
          text="Fundos são reservas separadas do caixa (giro, manutenção, equipe, investimento…). Cada um tem uma meta e uma regra de quanto guardar."
          action={
            canEdit ? (
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setEditing('new')}>
                + Novo fundo
              </button>
            ) : undefined
          }
        />
      ) : (
        <>
          <section className="fin-kpis">
            <Kpi label="Guardado nas caixinhas" value={brl(total)} />
            <Kpi
              label="Reservado, a enviar"
              value={brl(toSend)}
              sub={toSend > 0 ? 'Separado das vendas, ainda na conta' : 'Nada pendente de envio'}
            />
            <Kpi
              label="Resgates programados"
              value={brl(toReceive)}
              sub={
                toReceive > 0 ? 'Ainda não feitos: já entram na projeção do mês' : 'Nenhum resgate previsto'
              }
            />
            <Kpi label="Meta das reservas" value={brl(target)} />
            <Kpi
              label="Cobertura"
              value={target ? `${Math.round((total / target) * 100)}%` : '—'}
              sub={target ? undefined : 'Defina a meta de cada fundo'}
            />
          </section>
          <section className="fin-split fin-split--funds">
            <div className="fin-fund-col">
              {canEdit && (
                <div className="fin-actions">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setEditing('new')}>
                    + Novo fundo
                  </button>
                  {toSend > 0 && (
                    <button type="button" className="btn btn-primary btn-sm" onClick={() => setSending(true)}>
                      Enviar reservas às caixinhas
                    </button>
                  )}
                  {toReceive > 0 && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setRedeeming(true)}
                    >
                      Dar baixa em resgates programados
                    </button>
                  )}
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setMoving('any')}>
                    Aplicar, resgatar ou programar
                  </button>
                </div>
              )}
              <div className="fin-funds">
                {funds.map((f) => {
                  const real = bal.get(f.id) ?? 0
                  const p = f.target_cents ? real / f.target_cents : 0
                  return (
                    <div key={f.id} className={`fin-fund ${selected === f.id ? 'is-sel' : ''}`}>
                      <button
                        type="button"
                        className="fin-fund-main"
                        onClick={() => setSelected(selected === f.id ? null : f.id)}
                        aria-pressed={selected === f.id}
                        title="Filtrar movimentações deste fundo"
                      >
                        <span className="fin-fund-top">
                          <b>{f.name}</b>
                          {f.code && <small className="fin-code">{f.code}</small>}
                        </span>
                        <strong>{brl(real)}</strong>
                        {(reserved.get(f.id) ?? 0) > 0 && (
                          <small className="fin-fund-reserved">
                            + {brl(reserved.get(f.id) ?? 0)} reservado, a enviar
                          </small>
                        )}
                        {(scheduled.get(f.id) ?? 0) > 0 && (
                          <small className="fin-fund-reserved">
                            − {brl(scheduled.get(f.id) ?? 0)} resgate programado
                          </small>
                        )}
                        <span className="fin-fund-track">
                          <i
                            className={p >= 0.75 ? 'is-ok' : p >= 0.3 ? 'is-warn' : 'is-danger'}
                            style={{ width: `${Math.max(0, Math.min(100, p * 100))}%` }}
                          />
                        </span>
                        <span className="fin-fund-foot">
                          <span>
                            {f.rule_text ||
                              (ruleLabel(f) ? `Separa ${ruleLabel(f)} por venda` : 'Sem regra definida')}
                          </span>
                          <span>meta {f.target_cents ? brlK(f.target_cents) : '—'}</span>
                        </span>
                      </button>
                      {canEdit && (
                        <button
                          type="button"
                          className="link-button fin-fund-edit"
                          onClick={() => setEditing(f)}
                        >
                          Editar
                        </button>
                      )}
                    </div>
                  )
                })}
              </div>
            </div>
            <div className="af-card fin-moves">
              <div className="fin-card-head">
                <h2>Movimentações{selected ? ` · ${names.get(selected)?.name}` : ''}</h2>
                {selected && (
                  <button type="button" className="link-button" onClick={() => setSelected(null)}>
                    Ver todos
                  </button>
                )}
              </div>
              {moves.length === 0 ? (
                <p className="muted fin-empty-line">Nenhuma movimentação registrada.</p>
              ) : (
                <div className="fin-move-list">
                  {shownMoves.map((m) => (
                    <div
                      key={m.id}
                      className={`fin-move ${m.status === 'reservado' ? 'is-reserved' : ''} ${m.status === 'programado' ? 'is-scheduled' : ''}`}
                    >
                      <span className="fin-move-main">
                        <b>{m.description}</b>
                        <small>
                          {dateBr(m.move_date)} · {names.get(m.fund_id)?.name} ·{' '}
                          {contas.length > 1 &&
                            m.kind === 'movimento' &&
                            m.status !== 'reservado' &&
                            (canEdit ? (
                              <select
                                className="fin-move-acc"
                                value={m.account_id ?? ''}
                                aria-label={`Conta da movimentação ${m.description}`}
                                title="De qual conta corrente saiu ou voltou o dinheiro"
                                onChange={(e) =>
                                  run(
                                    () => fin.setFundMoveAccount(m.id, e.target.value || null),
                                    'Conta da movimentação atualizada.',
                                  )
                                }
                              >
                                <option value="">Sem conta definida</option>
                                {contas.map((a) => (
                                  <option key={a.id} value={a.id}>
                                    {a.name.trim()}
                                  </option>
                                ))}
                              </select>
                            ) : (
                              <>
                                {contas.find((a) => a.id === m.account_id)?.name.trim() ??
                                  'sem conta definida'}
                              </>
                            ))}
                          {contas.length > 1 && m.kind === 'movimento' && m.status !== 'reservado'
                            ? ' · '
                            : ''}
                          {m.status === 'reservado'
                            ? 'Reservado (ainda na conta)'
                            : m.status === 'programado'
                              ? 'Resgate programado (ainda não feito)'
                              : m.kind === 'abertura'
                                ? 'Saldo de abertura (não mexe no caixa)'
                                : m.kind === 'rendimento'
                                  ? 'Rendimento (não mexe no caixa)'
                                  : m.kind === 'ajuste'
                                    ? 'Ajuste de conciliação (não mexe no caixa)'
                                    : m.amount_cents < 0
                                      ? 'Resgate'
                                      : 'Enviado à caixinha'}
                        </small>
                      </span>
                      <b
                        className={
                          m.status === 'reservado' || m.status === 'programado'
                            ? 'is-warn'
                            : m.amount_cents < 0
                              ? 'is-ok'
                              : ''
                        }
                      >
                        {m.amount_cents > 0 ? '+ ' : ''}
                        {brl(m.amount_cents)}
                      </b>
                      {canEdit && (
                        <button
                          type="button"
                          className="fin-x"
                          aria-label={`Apagar movimentação ${m.description}`}
                          onClick={() =>
                            confirmDelete('esta movimentação') &&
                            run(() => fin.deleteFundMove(m.id), 'Movimentação apagada.')
                          }
                        >
                          ×
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
              {moves.length > 10 && (
                <button type="button" className="link-button" onClick={() => setShowAll(!showAll)}>
                  {showAll ? 'Mostrar menos' : `Ver as ${moves.length} movimentações`}
                </button>
              )}
              <p className="af-hint">
                Reservado é só uma separação: o dinheiro segue na conta. Ao enviar para a caixinha vira
                aplicação e sai do caixa; resgate volta para o caixa como entrada de fundo. Resgate programado
                é uma previsão: só mexe no saldo do fundo e no caixa quando você dá baixa. O saldo final do
                mês na Visão geral já considera isso.
              </p>
            </div>
          </section>
          <FundClosing data={data} ym={ym} />
        </>
      )}
      {redeeming && (
        <RedeemDrawer data={data} notify={notify} reload={reload} onClose={() => setRedeeming(false)} />
      )}
      {sending && (
        <SendDrawer
          data={data}
          ym={ym}
          notify={notify}
          reload={reload}
          onClose={() => setSending(false)}
          goto={goto}
        />
      )}
      {editing && (
        <FundDrawer
          fund={editing === 'new' ? null : editing}
          notify={notify}
          reload={reload}
          onClose={() => setEditing(null)}
        />
      )}
      {moving && (
        <MoveDrawer
          {...{ data, ym, notify, reload }}
          fundId={moving === 'any' ? (selected ?? '') : moving}
          onClose={() => setMoving(null)}
        />
      )}
    </>
  )
}

function FundDrawer({
  fund,
  notify,
  reload,
  onClose,
}: {
  fund: FinFund | null
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const [name, setName] = useState(fund?.name ?? '')
  const [code, setCode] = useState(fund?.code ?? '')
  const [target, setTarget] = useState(moneyField(fund?.target_cents))
  const [rule, setRule] = useState(fund?.rule_text ?? '')
  const [percent, setPercent] = useState(
    fund?.percent_bps ? String(fund.percent_bps / 100).replace('.', ',') : '',
  )
  const [fixed, setFixed] = useState(moneyField(fund?.fixed_cents))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, run } = useRun(notify, reload)

  async function submit() {
    const e: Record<string, string> = {}
    if (!name.trim()) e.name = 'Dê um nome ao fundo (ex.: Fundo de Giro).'
    const t = target.trim() ? parseMoney(target) : 0
    if (t === null || t < 0) e.target = 'Valor inválido. Use algo como 3.833,50 ou deixe em branco.'
    const pct = percent.trim() ? Number(percent.replace(',', '.')) : null
    if (pct !== null && (!Number.isFinite(pct) || pct <= 0 || pct > 100))
      e.percent = 'Use um percentual entre 0,01 e 100.'
    const fx = fixed.trim() ? parseMoney(fixed) : null
    if (fixed.trim() && (fx === null || fx <= 0))
      e.fixed = 'Valor inválido. Use algo como 100,00 ou deixe em branco.'
    setErrors(e)
    if (Object.keys(e).length) return
    const ok = await run(
      () =>
        fin.saveFund({
          id: fund?.id,
          name,
          code,
          target_cents: t ?? 0,
          rule_text: rule,
          percent_bps: pct === null ? null : Math.round(pct * 100),
          fixed_cents: fx,
        }),
      'Fundo salvo.',
    )
    if (ok) onClose()
  }

  return (
    <Drawer
      title={fund ? 'Editar fundo' : 'Novo fundo'}
      onClose={onClose}
      footer={
        <>
          {fund && (
            <button
              type="button"
              className="btn btn-ghost btn-sm fin-danger-btn"
              disabled={busy}
              onClick={async () => {
                if (
                  window.confirm('Arquivar este fundo? O histórico de movimentações é mantido.') &&
                  (await run(() => fin.setFundArchived(fund.id, true), 'Fundo arquivado.'))
                )
                  onClose()
              }}
            >
              Arquivar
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
      <div className="fin-grid2 fin-grid2--code">
        <Field label="Nome" required error={errors.name}>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Fundo de Giro" />
        </Field>
        <Field label="Sigla" hint="Até 3 letras">
          <input value={code} maxLength={3} onChange={(e) => setCode(e.target.value)} placeholder="FG" />
        </Field>
      </div>
      <Field label="Meta (R$)" error={errors.target} hint="Quanto este fundo deve ter guardado.">
        <input
          inputMode="decimal"
          value={target}
          onChange={(e) => setTarget(e.target.value)}
          placeholder="0,00"
        />
      </Field>
      <Field label="Regra de aplicação" hint="Texto livre. Ex.: 10% por contrato; fixo mensal.">
        <input value={rule} onChange={(e) => setRule(e.target.value)} />
      </Field>
      <div className="fin-grid2">
        <Field
          label="Percentual por venda (%)"
          error={errors.percent}
          hint="Ex.: 5. Calculado sobre o valor da entrada."
        >
          <input
            inputMode="decimal"
            value={percent}
            onChange={(e) => setPercent(e.target.value)}
            placeholder="5"
          />
        </Field>
        <Field
          label="Valor fixo por venda (R$)"
          error={errors.fixed}
          hint="Ex.: 100,00 de deslocamento. Soma ao percentual."
        >
          <input
            inputMode="decimal"
            value={fixed}
            onChange={(e) => setFixed(e.target.value)}
            placeholder="0,00"
          />
        </Field>
      </div>
      <p className="af-hint">
        Ao separar os fundos de uma venda (Lançamentos), a proposta já vem calculada por essas regras e dá
        para ajustar caso a caso.
      </p>
    </Drawer>
  )
}

function MoveDrawer({
  data,
  ym,
  fundId,
  notify,
  reload,
  onClose,
}: {
  data: Ctx['data']
  ym: string
  fundId: string
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const funds = data.funds.filter((f) => !f.archived_at)
  const [fund, setFund] = useState(fundId)
  const [dir, setDir] = useState<'apply' | 'redeem'>('apply')
  const [planned, setPlanned] = useState(false)
  const contas = data.accounts.filter((a) => a.kind === 'conta' && !a.archived_at)
  const [accountId, setAccountId] = useState(defaultAccountId(data.accounts))
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(todayIso().startsWith(ym) ? todayIso() : `${ym}-01`)
  const [desc, setDesc] = useState('')
  const [base, setBase] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, run } = useRun(notify, reload)
  const f = funds.find((x) => x.id === fund)
  const balance = fundBalances(data).get(fund) ?? 0
  const incomes = monthEntries(data, ym).filter((e) => e.kind === 'entrada')

  function pickBase(id: string) {
    setBase(id)
    const e = incomes.find((x) => x.id === id)
    if (e && f?.percent_bps) {
      setAmount(moneyField(Math.round((e.amount_cents * f.percent_bps) / 10000)))
      setDesc(`Aplicação ${f.code || f.name} ${f.percent_bps / 100}% — ${e.description}`)
      setDir('apply')
    }
  }

  async function submit() {
    const e: Record<string, string> = {}
    const cents = parseMoney(amount)
    if (!fund) e.fund = 'Escolha o fundo.'
    if (!cents || cents <= 0) e.amount = 'Informe um valor maior que zero.'
    else if (dir === 'redeem' && !planned && cents > balance)
      e.amount = `O fundo só tem ${brl(balance)} guardado.`
    if (!date) e.date = 'Informe a data.'
    if (!desc.trim()) e.desc = 'Descreva a movimentação (ex.: Aplicação 10% — Cris Lima).'
    setErrors(e)
    if (Object.keys(e).length) return
    const programar = dir === 'redeem' && planned
    const ok = await run(
      () =>
        fin.addFundMove({
          fund_id: fund,
          move_date: date,
          description: desc,
          amount_cents: dir === 'apply' ? cents! : -cents!,
          status: programar ? 'programado' : 'aplicado',
          account_id: accountId || null,
        }),
      dir === 'apply'
        ? 'Aplicação registrada.'
        : programar
          ? 'Resgate programado: já entra na projeção do mês.'
          : 'Resgate registrado.',
    )
    if (ok) onClose()
  }

  return (
    <Drawer
      title="Registrar movimentação"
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
      <Field label="Fundo" required error={errors.fund}>
        <select
          value={fund}
          onChange={(e) => {
            setFund(e.target.value)
            setBase('')
          }}
        >
          <option value="">Selecione…</option>
          {funds.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </Field>
      <div className="segmented fin-seg" role="group" aria-label="Tipo de movimentação">
        <button type="button" className={dir === 'apply' ? 'is-active' : ''} onClick={() => setDir('apply')}>
          Aplicar (caixa → fundo)
        </button>
        <button
          type="button"
          className={dir === 'redeem' ? 'is-active' : ''}
          onClick={() => setDir('redeem')}
        >
          Resgatar (fundo → caixa)
        </button>
      </div>
      {dir === 'redeem' && (
        <div className="segmented fin-seg" role="group" aria-label="Quando o resgate acontece">
          <button type="button" className={!planned ? 'is-active' : ''} onClick={() => setPlanned(false)}>
            Já foi feito
          </button>
          <button type="button" className={planned ? 'is-active' : ''} onClick={() => setPlanned(true)}>
            Programar (ainda vai acontecer)
          </button>
        </div>
      )}
      {contas.length > 1 && (
        <Field
          label={dir === 'apply' ? 'Sai de qual conta' : 'Volta para qual conta'}
          hint="Para o saldo de cada conta bater com o banco."
        >
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {contas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name.trim()}
              </option>
            ))}
          </select>
        </Field>
      )}
      {dir === 'redeem' && planned && (
        <p className="af-note">
          Resgate programado não mexe no saldo do fundo nem no caixa de hoje. Ele entra na projeção do mês e,
          quando acontecer, você dá baixa em Fundos e reservas.
        </p>
      )}
      {f?.percent_bps && incomes.length > 0 && (
        <Field
          label={`Calcular ${f.percent_bps / 100}% sobre uma entrada do mês`}
          hint="Opcional: preenche valor e descrição."
        >
          <select value={base} onChange={(e) => pickBase(e.target.value)}>
            <option value="">Não calcular</option>
            {incomes.map((e) => (
              <option key={e.id} value={e.id}>
                {e.description} · {brl(e.amount_cents)}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="fin-grid2">
        <Field
          label="Valor (R$)"
          required
          error={errors.amount}
          hint={
            fund
              ? `Saldo do fundo: ${brl(balance)}${dir === 'redeem' && planned && parseMoney(amount) && parseMoney(amount)! > balance ? '. Está acima do saldo de hoje: só dá para dar baixa quando o fundo tiver esse valor.' : ''}`
              : undefined
          }
        >
          <input
            inputMode="decimal"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0,00"
          />
        </Field>
        <Field label={dir === 'redeem' && planned ? 'Data prevista' : 'Data'} required error={errors.date}>
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
      <Field label="Descrição" required error={errors.desc}>
        <input
          value={desc}
          onChange={(e) => setDesc(e.target.value)}
          placeholder="Aplicação 10% — Cris Lima"
        />
      </Field>
    </Drawer>
  )
}

/** Fechamento do mês: por fundo, o que foi separado das vendas, enviado, resgatado e quanto sobrou. */
function FundClosing({ data, ym }: { data: Ctx['data']; ym: string }) {
  const rows = fundClosing(data, ym)
  const sum = (f: (r: (typeof rows)[number]) => number) => rows.reduce((a, r) => a + f(r), 0)
  return (
    <section className="af-card fin-closing" aria-labelledby="fin-closing-title">
      <div className="fin-card-head">
        <h2 id="fin-closing-title">Fechamento de {monthLabel(ym)}</h2>
      </div>
      <div className="fin-table fin-closing-table" role="table" aria-label="Fechamento dos fundos no mês">
        <div className="fin-tr fin-th" role="row">
          <span role="columnheader">Fundo</span>
          <span role="columnheader" className="is-right">
            Separado das vendas
          </span>
          <span role="columnheader" className="is-right">
            Enviado
          </span>
          <span role="columnheader" className="is-right">
            Resgatado
          </span>
          <span role="columnheader" className="is-right">
            A enviar
          </span>
          <span role="columnheader" className="is-right">
            Saldo guardado
          </span>
        </div>
        {rows.map((r) => (
          <div key={r.fund.id} className="fin-tr" role="row">
            <span role="cell">
              <b>{r.fund.name}</b>
            </span>
            <span role="cell" className="is-right">
              {brl(r.separated)}
            </span>
            <span role="cell" className="is-right">
              {brl(r.sent)}
            </span>
            <span role="cell" className={`is-right ${r.redeemed ? 'is-ok' : ''}`}>
              {r.redeemed ? `+ ${brl(r.redeemed)}` : brl(0)}
            </span>
            <span role="cell" className={`is-right ${r.toSend ? 'is-warn' : ''}`}>
              {brl(r.toSend)}
            </span>
            <span role="cell" className="is-right">
              <b>{brl(r.balance)}</b>
            </span>
          </div>
        ))}
        <div className="fin-tr fin-tr--total" role="row">
          <span role="cell">
            <b>Total</b>
          </span>
          <span role="cell" className="is-right">
            {brl(sum((r) => r.separated))}
          </span>
          <span role="cell" className="is-right">
            {brl(sum((r) => r.sent))}
          </span>
          <span role="cell" className="is-right">
            {brl(sum((r) => r.redeemed))}
          </span>
          <span role="cell" className="is-right">
            {brl(sum((r) => r.toSend))}
          </span>
          <span role="cell" className="is-right">
            <b>{brl(sum((r) => r.balance))}</b>
          </span>
        </div>
      </div>
      <p className="af-hint">
        Resgates aparecem como entrada de fundo em Lançamentos, separados do faturamento. O faturamento e o
        limite MEI só contam vendas.
      </p>
    </section>
  )
}

/** Dá baixa nas reservas: escolhe quais foram para a caixinha e em que data. */
function SendDrawer({
  data,
  ym,
  notify,
  reload,
  onClose,
  goto,
}: {
  data: Ctx['data']
  ym: string
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
  goto: Ctx['goto']
}) {
  const fin = useFinance()
  const items = data.moves
    .filter((m) => m.status === 'reservado')
    .sort((a, b) => a.move_date.localeCompare(b.move_date))
  const names = new Map(data.funds.map((f) => [f.id, f.name]))
  const [picked, setPicked] = useState<Set<string>>(new Set(items.map((m) => m.id)))
  const [date, setDate] = useState(todayIso().startsWith(ym) ? todayIso() : `${ym}-01`)
  const contas = data.accounts.filter((a) => a.kind === 'conta' && !a.archived_at)
  const [accountId, setAccountId] = useState(defaultAccountId(data.accounts))
  const [error, setError] = useState<string | null>(null)
  const { busy, run } = useRun(notify, reload)
  const chosen = items.filter((m) => picked.has(m.id))
  const total = chosen.reduce((a, m) => a + m.amount_cents, 0)
  const byFund = new Map<string, number>()
  for (const m of chosen) byFund.set(m.fund_id, (byFund.get(m.fund_id) ?? 0) + m.amount_cents)

  function toggle(id: string) {
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function submit() {
    if (!date) return setError('Informe a data em que enviou.')
    if (!chosen.length) return setError('Marque ao menos uma reserva.')
    setError(null)
    if (
      await run(
        () =>
          fin.sendReserved(
            chosen.map((m) => m.id),
            date,
            accountId || null,
          ),
        `${chosen.length} reserva${chosen.length === 1 ? '' : 's'} enviada${chosen.length === 1 ? '' : 's'} às caixinhas.`,
      )
    )
      onClose()
  }

  return (
    <Drawer
      title="Enviar reservas às caixinhas"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={submit}
            disabled={busy || !chosen.length}
          >
            {busy ? 'Salvando…' : `Dar baixa em ${brl(total)}`}
          </button>
        </>
      }
    >
      <p className="af-note">
        Marque o que você já transferiu para a caixinha. Cada item sai do caixa na data informada e passa a
        somar no saldo do fundo.
      </p>
      {error && (
        <p className="af-error" role="alert">
          {error}
        </p>
      )}
      <Field label="Data do envio" required>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {contas.length > 1 && (
        <Field label="Saiu de qual conta" hint="Para o saldo de cada conta bater com o banco.">
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {contas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name.trim()}
              </option>
            ))}
          </select>
        </Field>
      )}
      <div className="fin-pick">
        {items.map((m) => (
          <label key={m.id} className="fin-pick-row">
            <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} />
            <span className="fin-pick-main">
              <b>{m.description}</b>
              <small>
                {names.get(m.fund_id)} · reservado em {dateBr(m.move_date)}
              </small>
            </span>
            <b>{brl(m.amount_cents)}</b>
          </label>
        ))}
      </div>
      {byFund.size > 0 && (
        <p className="af-hint">
          Por fundo: {[...byFund.entries()].map(([id, c]) => `${names.get(id)} ${brl(c)}`).join(' · ')}.
        </p>
      )}
      <button
        type="button"
        className="link-button"
        onClick={() => {
          onClose()
          goto('lancamentos')
        }}
      >
        Ver as vendas de origem em Lançamentos
      </button>
    </Drawer>
  )
}

/** Dá baixa nos resgates programados: escolhe quais já aconteceram e em que data o dinheiro voltou para a conta. */
function RedeemDrawer({
  data,
  notify,
  reload,
  onClose,
}: {
  data: Ctx['data']
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const items = data.moves
    .filter((m) => m.status === 'programado')
    .sort((a, b) => a.move_date.localeCompare(b.move_date))
  const names = new Map(data.funds.map((f) => [f.id, f.name]))
  const bal = fundBalances(data)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [date, setDate] = useState(todayIso())
  const [error, setError] = useState<string | null>(null)
  const { busy, run } = useRun(notify, reload)
  const chosen = items.filter((m) => picked.has(m.id))
  const total = chosen.reduce((a, m) => a - m.amount_cents, 0)

  function toggle(id: string) {
    setError(null)
    setPicked((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function submit() {
    if (!date) return setError('Informe a data em que o dinheiro voltou para a conta.')
    if (!chosen.length) return setError('Marque ao menos um resgate.')
    const byFund = new Map<string, number>()
    for (const m of chosen) byFund.set(m.fund_id, (byFund.get(m.fund_id) ?? 0) - m.amount_cents)
    for (const [id, c] of byFund)
      if (c > (bal.get(id) ?? 0))
        return setError(
          `${names.get(id)} só tem ${brl(bal.get(id) ?? 0)} guardado e você marcou ${brl(c)}. Desmarque algum item ou lance a aplicação antes.`,
        )
    setError(null)
    if (
      await run(
        () =>
          fin.executeScheduled(
            chosen.map((m) => m.id),
            date,
          ),
        `${chosen.length} resgate${chosen.length === 1 ? '' : 's'} com baixa dada.`,
      )
    )
      onClose()
  }

  return (
    <Drawer
      title="Dar baixa em resgates programados"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose} disabled={busy}>
            Cancelar
          </button>
          <button type="button" className="btn btn-primary btn-sm" onClick={submit} disabled={busy}>
            {busy ? 'Salvando…' : chosen.length ? `Dar baixa em ${brl(total)}` : 'Dar baixa'}
          </button>
        </>
      }
    >
      <p className="af-note">
        Marque o que já foi resgatado. Cada item volta para o caixa na data informada e sai do saldo do fundo.
      </p>
      {error && (
        <p className="af-error" role="alert">
          {error}
        </p>
      )}
      <Field label="Data do resgate" required>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="fin-pick">
        {items.map((m) => (
          <label key={m.id} className="fin-pick-row">
            <input type="checkbox" checked={picked.has(m.id)} onChange={() => toggle(m.id)} />
            <span className="fin-pick-main">
              <b>{m.description}</b>
              <small>
                {names.get(m.fund_id)} · previsto para {dateBr(m.move_date)}
              </small>
            </span>
            <b>{brl(-m.amount_cents)}</b>
          </label>
        ))}
      </div>
    </Drawer>
  )
}
