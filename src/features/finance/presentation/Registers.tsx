import { useState } from 'react'
import {
  CARD_PALETTE,
  brl,
  cardColor,
  moneyField,
  parseMoney,
  todayIso,
  type AccountKind,
  type EntryKind,
  type FinAccount,
  type FinCategory,
} from '../domain/finance'
import { useRun } from './use-run'
import { Drawer, Field, type Ctx } from './shared'
import { useFinance } from './finance-context'

/** Cadastros: contas e cartões, categorias. */
export function Registers({ data, canEdit, notify, reload }: Ctx) {
  const fin = useFinance()
  const [account, setAccount] = useState<FinAccount | 'conta' | 'cartao' | null>(null)
  const [category, setCategory] = useState<FinCategory | EntryKind | null>(null)
  const [showArchived, setShowArchived] = useState(false)
  const { busy, run } = useRun(notify, reload)
  const accounts = data.accounts.filter((a) => showArchived || !a.archived_at)
  const cats = (k: EntryKind) =>
    data.categories.filter((c) => c.kind === k && (showArchived || !c.archived_at))
  const archivedCount =
    data.accounts.filter((a) => a.archived_at).length + data.categories.filter((c) => c.archived_at).length

  return (
    <>
      <section className="af-card">
        <div className="fin-card-head">
          <div>
            <h2>Contas e cartões</h2>
            <p className="muted">
              Contas correntes movem o caixa. Cartões guardam as compras de cada fatura.
            </p>
          </div>
          {canEdit && (
            <div className="fin-actions">
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAccount('conta')}>
                + Conta corrente
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAccount('cartao')}>
                + Cartão
              </button>
            </div>
          )}
        </div>
        {accounts.length === 0 ? (
          <p className="muted fin-empty-line">Nenhuma conta cadastrada.</p>
        ) : (
          <div className="fin-reg-list">
            {accounts.map((a) => (
              <div key={a.id} className={`fin-reg ${a.archived_at ? 'is-archived' : ''}`}>
                <span className="fin-reg-main">
                  <b>
                    {a.kind === 'cartao' && (
                      <i
                        className="fin-card-dot"
                        style={{
                          background: cardColor(
                            a,
                            data.accounts.filter((x) => x.kind === 'cartao'),
                          ),
                        }}
                        aria-hidden
                      />
                    )}
                    {a.name}
                    {a.last4 ? ` ••${a.last4}` : ''}
                  </b>
                  <small>
                    {a.kind === 'conta'
                      ? `Conta corrente · saldo inicial ${brl(a.opening_balance_cents)} em ${a.opening_date?.split('-').reverse().join('/')}`
                      : `Cartão · fecha dia ${a.closing_day}, vence dia ${a.due_day}${a.limit_cents ? ` · limite ${brl(a.limit_cents)}` : ''}`}
                    {a.archived_at ? ' · arquivada' : ''}
                  </small>
                </span>
                {canEdit && (
                  <button type="button" className="link-button" onClick={() => setAccount(a)}>
                    Editar
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="fin-pair">
        {(['entrada', 'saida'] as const).map((k) => (
          <div key={k} className="af-card">
            <div className="fin-card-head">
              <div>
                <h2>{k === 'entrada' ? 'Segmentos (entradas)' : 'Tipos de custo (saídas)'}</h2>
                {k === 'entrada' && (
                  <p className="muted">Desmarque “conta como receita” para aporte, reembolso e rendimento.</p>
                )}
              </div>
              {canEdit && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setCategory(k)}>
                  + Novo
                </button>
              )}
            </div>
            {cats(k).length === 0 ? (
              <p className="muted fin-empty-line">Nada cadastrado.</p>
            ) : (
              <div className="fin-reg-list">
                {cats(k).map((c) => (
                  <div key={c.id} className={`fin-reg ${c.archived_at ? 'is-archived' : ''}`}>
                    <span className="fin-reg-main">
                      <b>{c.name}</b>
                      {k === 'entrada' && (
                        <small>
                          {[
                            c.is_aporte ? 'Aporte (dinheiro de fora)' : '',
                            c.is_extra ? 'Venda extra (não é contrato)' : '',
                            c.counts_revenue ? 'Conta como receita' : 'Não conta como receita',
                            c.archived_at ? 'arquivada' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                      {k === 'saida' && (c.settles_card || c.counts_payroll || c.archived_at) && (
                        <small>
                          {[
                            c.settles_card ? 'Pagamento de fatura (não é custo)' : '',
                            c.counts_payroll ? 'Folha (Fator R)' : '',
                            c.archived_at ? 'arquivada' : '',
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </small>
                      )}
                    </span>
                    {canEdit && (
                      <button type="button" className="link-button" onClick={() => setCategory(c)}>
                        Editar
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        ))}
      </section>

      <div className="fin-actions">
        {canEdit && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy}
            onClick={() =>
              run(async () => {
                const n = await fin.seedSuggestedCategories(data.categories)
                notify(
                  'ok',
                  n ? `${n} categorias sugeridas adicionadas.` : 'Todas as sugestões já estão cadastradas.',
                )
              })
            }
          >
            Usar categorias sugeridas
          </button>
        )}
        {archivedCount > 0 && (
          <label className="fin-check">
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Mostrar arquivadas ({archivedCount})
          </label>
        )}
      </div>

      <ImportBatches data={data} canEdit={canEdit} notify={notify} reload={reload} />

      {account && (
        <AccountDrawer
          account={account}
          accounts={data.accounts.filter((a) => a.kind === 'cartao')}
          notify={notify}
          reload={reload}
          onClose={() => setAccount(null)}
        />
      )}
      {category && (
        <CategoryDrawer
          category={category}
          notify={notify}
          reload={reload}
          onClose={() => setCategory(null)}
        />
      )}
    </>
  )
}

/** Cargas feitas por planilha: cada uma pode ser desfeita inteira (apaga o que criou e devolve o que alterou). */
function ImportBatches({
  data,
  canEdit,
  notify,
  reload,
}: Pick<Ctx, 'data' | 'canEdit' | 'notify' | 'reload'>) {
  const fin = useFinance()
  const { busy, run } = useRun(notify, reload)
  if (!data.batches.length) return null
  const num = (v: unknown) => (typeof v === 'number' ? v : 0)
  return (
    <section className="af-card fin-batches" aria-labelledby="fin-batches-title">
      <div className="fin-card-head">
        <div>
          <h2 id="fin-batches-title">Cargas de histórico</h2>
          <p className="muted">
            Tudo que entrou por planilha leva o lote. Desfazer apaga o que o lote criou e devolve o nome, a
            categoria e as observações que ele alterou.
          </p>
        </div>
      </div>
      <div className="fin-reg-list">
        {data.batches.map((b) => (
          <div key={b.id} className={`fin-reg ${b.reverted_at ? 'is-archived' : ''}`}>
            <span className="fin-reg-main">
              <b>{b.label}</b>
              <small>
                {new Date(b.created_at).toLocaleDateString('pt-BR')} · {num(b.summary.entries_created)}{' '}
                lançamentos criados · {num(b.summary.entries_updated)} enriquecidos ·{' '}
                {num(b.summary.fund_moves)} movimentos de fundos
                {b.reverted_at ? ` · desfeito em ${new Date(b.reverted_at).toLocaleDateString('pt-BR')}` : ''}
              </small>
            </span>
            {canEdit && !b.reverted_at && (
              <button
                type="button"
                className="link-button danger"
                disabled={busy}
                onClick={() => {
                  if (
                    !window.confirm(
                      `Desfazer a carga “${b.label}”? Os lançamentos criados por ela serão apagados e o que ela alterou volta ao que era.`,
                    )
                  )
                    return
                  void run(async () => {
                    const r = await fin.undoImportBatch(b.id)
                    notify(
                      'ok',
                      `Carga desfeita: ${r.entries_removed} lançamentos removidos, ${r.fund_moves_removed} movimentos de fundos removidos, ${r.entries_restored} devolvidos ao que eram.`,
                    )
                  })
                }}
              >
                Desfazer
              </button>
            )}
          </div>
        ))}
      </div>
    </section>
  )
}

export function AccountDrawer({
  account,
  accounts = [],
  notify,
  reload,
  onClose,
}: {
  account: FinAccount | AccountKind
  accounts?: FinAccount[]
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const edit = typeof account === 'string' ? null : account
  const kind: AccountKind = typeof account === 'string' ? account : account.kind
  const [name, setName] = useState(edit?.name ?? '')
  const [last4, setLast4] = useState(edit?.last4 ?? '')
  const [opening, setOpening] = useState(edit ? moneyField(edit.opening_balance_cents) : '')
  const [openDate, setOpenDate] = useState(edit?.opening_date ?? `${todayIso().slice(0, 4)}-01-01`)
  const [closing, setClosing] = useState(edit?.closing_day ? String(edit.closing_day) : '')
  const [due, setDue] = useState(edit?.due_day ? String(edit.due_day) : '')
  const [limit, setLimit] = useState(moneyField(edit?.limit_cents))
  const [color, setColor] = useState(edit?.color ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const { busy, run } = useRun(notify, reload)

  async function submit() {
    const e: Record<string, string> = {}
    if (!name.trim())
      e.name =
        kind === 'conta'
          ? 'Dê um nome à conta (ex.: Santander PJ).'
          : 'Dê um nome ao cartão (ex.: Porto Bank).'
    if (last4 && !/^\d{4}$/.test(last4)) e.last4 = 'Informe exatamente 4 dígitos ou deixe em branco.'
    let opening_balance_cents = 0
    if (kind === 'conta') {
      if (opening.trim()) {
        const c = parseMoney(opening)
        if (c === null) e.opening = 'Valor inválido. Use algo como 1.052,62 (pode ser negativo).'
        else opening_balance_cents = c
      }
      if (!openDate)
        e.openDate =
          'Informe desde quando o saldo vale. Lançamentos anteriores a esta data não entram no saldo.'
    } else {
      const c = Number(closing),
        d = Number(due)
      if (!Number.isInteger(c) || c < 1 || c > 31)
        e.closing = 'Informe o dia de fechamento da fatura (1 a 31).'
      if (!Number.isInteger(d) || d < 1 || d > 31) e.due = 'Informe o dia de vencimento (1 a 31).'
      if (limit.trim() && (parseMoney(limit) ?? -1) < 0) e.limit = 'Valor inválido.'
    }
    setErrors(e)
    if (Object.keys(e).length) return
    const ok = await run(
      () =>
        fin.saveAccount({
          id: edit?.id,
          name,
          kind,
          last4: last4 || null,
          opening_balance_cents,
          opening_date: kind === 'conta' ? openDate : null,
          closing_day: kind === 'cartao' ? Number(closing) : null,
          due_day: kind === 'cartao' ? Number(due) : null,
          limit_cents: kind === 'cartao' && limit.trim() ? parseMoney(limit) : null,
          color: kind === 'cartao' ? color || null : null,
        }),
      'Salvo.',
    )
    if (ok) onClose()
  }

  return (
    <Drawer
      title={
        edit
          ? kind === 'conta'
            ? 'Editar conta'
            : 'Editar cartão'
          : kind === 'conta'
            ? 'Nova conta corrente'
            : 'Novo cartão'
      }
      onClose={onClose}
      footer={
        <>
          {edit && (
            <button
              type="button"
              className="btn btn-ghost btn-sm fin-danger-btn"
              disabled={busy}
              onClick={async () => {
                if (
                  await run(
                    () => fin.setAccountArchived(edit.id, !edit.archived_at),
                    edit.archived_at ? 'Restaurada.' : 'Arquivada.',
                  )
                )
                  onClose()
              }}
            >
              {edit.archived_at ? 'Restaurar' : 'Arquivar'}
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
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Final" error={errors.last4} hint="4 dígitos">
          <input
            inputMode="numeric"
            maxLength={4}
            value={last4}
            onChange={(e) => setLast4(e.target.value.replace(/\D/g, ''))}
          />
        </Field>
      </div>
      {kind === 'conta' ? (
        <div className="fin-grid2">
          <Field
            label="Saldo inicial (R$)"
            error={errors.opening}
            hint="Quanto havia na conta na data ao lado."
          >
            <input
              inputMode="decimal"
              value={opening}
              onChange={(e) => setOpening(e.target.value)}
              placeholder="0,00"
            />
          </Field>
          <Field label="Saldo vale desde" required error={errors.openDate}>
            <input type="date" value={openDate} onChange={(e) => setOpenDate(e.target.value)} />
          </Field>
        </div>
      ) : (
        <>
          <div className="fin-grid2">
            <Field label="Dia que a fatura fecha" required error={errors.closing}>
              <input
                inputMode="numeric"
                value={closing}
                onChange={(e) => setClosing(e.target.value)}
                placeholder="13"
              />
            </Field>
            <Field label="Dia do vencimento" required error={errors.due}>
              <input
                inputMode="numeric"
                value={due}
                onChange={(e) => setDue(e.target.value)}
                placeholder="20"
              />
            </Field>
          </div>
          <Field label="Limite (R$)" error={errors.limit}>
            <input
              inputMode="decimal"
              value={limit}
              onChange={(e) => setLimit(e.target.value)}
              placeholder="0,00"
            />
          </Field>
          <Field
            label="Cor do cartão"
            hint="Aparece na tag e na faixa dos itens deste cartão em Lançamentos e Cartões."
          >
            <ColorPicker
              value={color}
              fallback={cardColor({ id: edit?.id ?? '', name, color: null }, accounts)}
              onChange={setColor}
            />
          </Field>
        </>
      )}
    </Drawer>
  )
}

function CategoryDrawer({
  category,
  notify,
  reload,
  onClose,
}: {
  category: FinCategory | EntryKind
  notify: Ctx['notify']
  reload: () => void
  onClose: () => void
}) {
  const fin = useFinance()
  const edit = typeof category === 'string' ? null : category
  const kind: EntryKind = typeof category === 'string' ? category : category.kind
  const [name, setName] = useState(edit?.name ?? '')
  const [rev, setRev] = useState(edit?.counts_revenue ?? true)
  const [settles, setSettles] = useState(edit?.settles_card ?? false)
  const [payroll, setPayroll] = useState(edit?.counts_payroll ?? false)
  const [aporte, setAporte] = useState(edit?.is_aporte ?? false)
  const [extra, setExtra] = useState(edit?.is_extra ?? false)
  const [error, setError] = useState('')
  const { busy, run } = useRun(notify, reload)
  async function submit() {
    if (!name.trim()) return setError('Preencha o nome.')
    setError('')
    if (
      await run(
        () =>
          fin.saveCategory({
            id: edit?.id,
            kind,
            name,
            counts_revenue: rev,
            settles_card: settles,
            counts_payroll: payroll && !settles,
            is_aporte: aporte,
            is_extra: extra && !aporte,
          }),
        'Salvo.',
      )
    )
      onClose()
  }
  return (
    <Drawer
      title={edit ? 'Editar categoria' : kind === 'entrada' ? 'Novo segmento' : 'Novo tipo de custo'}
      onClose={onClose}
      footer={
        <>
          {edit && (
            <button
              type="button"
              className="btn btn-ghost btn-sm fin-danger-btn"
              disabled={busy}
              onClick={async () => {
                if (
                  await run(
                    () => fin.setCategoryArchived(edit.id, !edit.archived_at),
                    edit.archived_at ? 'Restaurada.' : 'Arquivada.',
                  )
                )
                  onClose()
              }}
            >
              {edit.archived_at ? 'Restaurar' : 'Arquivar'}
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
      <Field label="Nome" required error={error}>
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      {kind === 'entrada' && (
        <label className="af-checkbox-row">
          <input type="checkbox" checked={rev} onChange={(e) => setRev(e.target.checked)} />
          <span>Conta como receita (faturamento, meta e limite MEI)</span>
        </label>
      )}
      {kind === 'entrada' && (
        <label className="af-checkbox-row">
          <input
            type="checkbox"
            checked={aporte}
            onChange={(e) => {
              setAporte(e.target.checked)
              if (e.target.checked) setRev(false)
            }}
          />
          <span>É aporte (dinheiro de fora da empresa): a Visão geral destaca quando há aporte no mês</span>
        </label>
      )}
      {kind === 'entrada' && (
        <label className="af-checkbox-row">
          <input
            type="checkbox"
            checked={extra}
            onChange={(e) => setExtra(e.target.checked)}
            disabled={aporte}
          />
          <span>
            É venda extra (avulsa, não é contrato): nos relatórios de vendas, entra à parte dos contratos
            fechados
          </span>
        </label>
      )}
      {kind === 'saida' && (
        <label className="af-checkbox-row">
          <input type="checkbox" checked={settles} onChange={(e) => setSettles(e.target.checked)} />
          <span>
            É pagamento de fatura de cartão (move o caixa, mas não é custo: os itens do cartão é que contam,
            cada um na sua categoria)
          </span>
        </label>
      )}
      {kind === 'saida' && (
        <label className="af-checkbox-row">
          <input
            type="checkbox"
            checked={payroll}
            onChange={(e) => setPayroll(e.target.checked)}
            disabled={settles}
          />
          <span>
            É folha de pagamento (salários, pró-labore e encargos): entra no Fator R do Simples Nacional.
            Prestadores PJ não contam.
          </span>
        </label>
      )}
    </Drawer>
  )
}

/** Primeiro acesso: sem nenhuma conta corrente não há o que mostrar — guia os dois passos. */
export function Onboarding({
  data,
  canEdit,
  notify,
  reload,
}: Pick<Ctx, 'data' | 'canEdit' | 'notify' | 'reload'>) {
  const fin = useFinance()
  const [open, setOpen] = useState(false)
  const { busy, run } = useRun(notify, reload)
  return (
    <div className="empty-state fin-empty">
      <h2>Vamos configurar as Finanças</h2>
      <p>
        Para começar, cadastre a conta corrente da empresa com o saldo de hoje. Depois, use as categorias
        sugeridas ou crie as suas.
      </p>
      {canEdit ? (
        <div className="fin-actions">
          <button type="button" className="btn btn-primary btn-sm" onClick={() => setOpen(true)}>
            1. Cadastrar conta corrente
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            disabled={busy || data.categories.length > 0}
            onClick={() =>
              run(async () => {
                await fin.seedSuggestedCategories(data.categories)
              }, 'Categorias sugeridas adicionadas.')
            }
          >
            2. Usar categorias sugeridas{data.categories.length > 0 ? ' ✓' : ''}
          </button>
        </div>
      ) : (
        <p className="af-note">Peça a quem edita Finanças para cadastrar a primeira conta.</p>
      )}
      {open && (
        <AccountDrawer account="conta" notify={notify} reload={reload} onClose={() => setOpen(false)} />
      )}
    </div>
  )
}

/** Escolha de cor: paleta discreta + cor livre. Vazio = usa a sugerida (mostrada como selecionada). */
function ColorPicker({
  value,
  fallback,
  onChange,
}: {
  value: string
  fallback: string
  onChange: (v: string) => void
}) {
  const current = (value || fallback).toLowerCase()
  return (
    <div className="fin-color-picker" role="radiogroup" aria-label="Cor do cartão">
      {CARD_PALETTE.map((c) => (
        <button
          key={c}
          type="button"
          role="radio"
          aria-checked={current === c}
          aria-label={`Cor ${c}`}
          className={`fin-swatch ${current === c ? 'is-sel' : ''}`}
          style={{ background: c }}
          onClick={() => onChange(c)}
        />
      ))}
      <label
        className={`fin-swatch fin-swatch--free ${!CARD_PALETTE.includes(current) ? 'is-sel' : ''}`}
        style={!CARD_PALETTE.includes(current) ? { background: current } : undefined}
        title="Outra cor"
      >
        <input
          type="color"
          value={current}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Escolher outra cor"
        />
      </label>
    </div>
  )
}
