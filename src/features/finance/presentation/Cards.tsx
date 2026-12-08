import { useMemo, useState, type CSSProperties } from 'react'
import {
  brl,
  brlK,
  cardColor,
  cardInvoice,
  dateBr,
  dayMonthBr,
  invoiceDueDate,
  monthName,
  parseYm,
  todayIso,
} from '../domain/finance'
import { useRun } from './use-run'
import { ImportDrawer } from './ImportDrawer'
import { EmptyCta, type Ctx } from './shared'
import { useFinance } from './finance-context'

export function Cards({ data, ym, canEdit, notify, reload, openEntry, goto }: Ctx) {
  const fin = useFinance()
  const cards = data.accounts.filter((a) => a.kind === 'cartao' && !a.archived_at)
  const [sel, setSel] = useState(cards[0]?.id ?? '')
  const [importing, setImporting] = useState(false)
  const { run } = useRun(notify, reload)
  // Sem cartão a tela sai antes (EmptyCta); daí em diante sempre há um selecionado.
  const card = (cards.find((c) => c.id === sel) ?? cards[0])!
  const m = parseYm(ym).m
  const catName = useMemo(() => new Map(data.categories.map((c) => [c.id, c.name])), [data.categories])

  if (!cards.length)
    return (
      <EmptyCta
        title="Nenhum cartão cadastrado"
        text="Cadastre o cartão da empresa (com o dia em que a fatura fecha e vence) para acompanhar os itens de cada fatura e separar o que é pessoal."
        action={
          <button type="button" className="btn btn-primary btn-sm" onClick={() => goto('cadastros')}>
            Ir para Cadastros
          </button>
        }
      />
    )

  const totals = (id: string) => {
    const c = cards.find((x) => x.id === id)!
    const items = cardInvoice(data, c, ym)
    return {
      items,
      total: items.reduce((a, e) => a + e.amount_cents, 0),
      personal: items.filter((e) => e.personal).reduce((a, e) => a + e.amount_cents, 0),
    }
  }
  const cur = totals(card.id)
  const due = invoiceDueDate(ym, card)
  const items = [...cur.items].sort((a, b) => a.entry_date.localeCompare(b.entry_date))
  const conta = data.accounts.find((a) => a.kind === 'conta' && !a.archived_at)
  const cartoesCat =
    data.categories.find((c) => c.kind === 'saida' && c.settles_card && !c.archived_at) ??
    data.categories.find((c) => c.kind === 'saida' && /cart[ãa]o|cart[õo]es|fatura/i.test(c.name))
  const alreadyPaid = data.entries.some(
    (e) =>
      e.kind === 'saida' &&
      e.account_id !== card.id &&
      e.description === `Fatura ${card.name}` &&
      e.entry_date.slice(0, 7) === due.slice(0, 7),
  )

  return (
    <>
      <section className="fin-cards">
        {cards.map((c) => {
          const t = totals(c.id)
          const used = c.limit_cents ? Math.min(100, (t.total / c.limit_cents) * 100) : 0
          return (
            <button
              key={c.id}
              type="button"
              className={`fin-card-tile ${c.id === card.id ? 'is-sel' : ''}`}
              style={{ '--card-color': cardColor(c, cards) } as CSSProperties}
              onClick={() => setSel(c.id)}
              aria-pressed={c.id === card.id}
            >
              <span className="fin-card-top">
                <b>
                  <i className="fin-card-dot" aria-hidden />
                  {c.name}
                </b>
                {c.last4 && <small>•••• {c.last4}</small>}
              </span>
              <span className="fin-card-val">
                <small>Fatura de {monthName(m)}</small>
                <strong>{brl(t.total)}</strong>
              </span>
              {c.limit_cents ? (
                <span className="fin-card-track">
                  <i style={{ width: `${used}%` }} />
                </span>
              ) : null}
              <span className="fin-card-foot">
                <span>
                  Fecha dia {c.closing_day} · vence dia {c.due_day}
                </span>
                {c.limit_cents ? <span>Limite {brlK(c.limit_cents)}</span> : null}
              </span>
            </button>
          )
        })}
      </section>

      <div
        className="af-card fin-invoice"
        style={{ '--card-color': cardColor(card, cards) } as CSSProperties}
      >
        <div className="fin-card-head">
          <div>
            <h2>Itens da fatura · {card.name}</h2>
            <p className="muted">
              Vence em {dateBr(due)}. Compras até o dia {card.closing_day} entram na fatura do mês.
            </p>
          </div>
          <div className="fin-totals">
            <span>
              Empresa <b>{brl(cur.total - cur.personal)}</b>
            </span>
            <span>
              Pessoal <b className="is-danger">{brl(cur.personal)}</b>
            </span>
          </div>
        </div>
        {canEdit && (
          <div className="fin-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() =>
                openEntry({ preset: { kind: 'saida', account_id: card.id, status: 'programado' } })
              }
            >
              + Compra no cartão
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImporting(true)}>
              Importar fatura (PDF ou texto)
            </button>
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={cur.total === 0}
              title={cur.total === 0 ? 'A fatura deste mês está vazia' : undefined}
              onClick={() =>
                openEntry({
                  preset: {
                    kind: 'saida',
                    description: `Fatura ${card.name}`,
                    amount_cents: cur.total,
                    entry_date: due,
                    account_id: conta?.id,
                    category_id: cartoesCat?.id ?? null,
                    status: due < todayIso() ? 'pago' : 'em_aberto',
                    payment_method: 'Débito em conta',
                  },
                })
              }
            >
              Registrar pagamento da fatura
            </button>
            {alreadyPaid && (
              <span className="af-hint">Já existe um lançamento “Fatura {card.name}” neste mês.</span>
            )}
          </div>
        )}
        {items.length === 0 ? (
          <p className="muted fin-empty-line">Nenhuma compra nesta fatura.</p>
        ) : (
          <div className="fin-table fin-table--card" role="table" aria-label="Itens da fatura">
            <div className="fin-tr fin-th" role="row">
              <span role="columnheader">Data</span>
              <span role="columnheader">Descrição</span>
              <span role="columnheader">Tipo</span>
              <span role="columnheader" className="is-right">
                Valor
              </span>
            </div>
            {items.map((e) => (
              <div key={e.id} className="fin-tr fin-tr--card-item" role="row">
                <span className="fin-day" role="cell">
                  {dayMonthBr(e.entry_date)}
                </span>
                <button
                  type="button"
                  className="fin-desc"
                  role="cell"
                  onClick={() => openEntry({ entry: e })}
                  title="Editar compra"
                >
                  <b>{e.description}</b>
                  <small>{catName.get(e.category_id ?? '') ?? 'Sem categoria'}</small>
                </button>
                <span role="cell">
                  <button
                    type="button"
                    className={`fin-pill ${e.personal ? 'fin-pill--danger' : 'fin-pill--neutral'}`}
                    disabled={!canEdit}
                    onClick={() => run(() => fin.setEntryPersonal(e.id, !e.personal))}
                    title={canEdit ? 'Clique para alternar Empresa / Pessoal' : undefined}
                  >
                    {e.personal ? 'Pessoal' : 'Empresa'}
                  </button>
                </span>
                <span
                  className={`fin-amount ${e.amount_cents < 0 ? 'is-ok' : ''}`}
                  role="cell"
                  title={e.amount_cents < 0 ? 'Crédito/estorno: abate a fatura' : undefined}
                >
                  {e.amount_cents < 0 ? `crédito ${brl(-e.amount_cents)}` : brl(e.amount_cents)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
      {importing && (
        <ImportDrawer
          mode="cartao"
          account={card}
          data={data}
          notify={notify}
          reload={reload}
          goto={goto}
          onClose={() => setImporting(false)}
        />
      )}
    </>
  )
}
