import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import {
  STATUS_CYCLE,
  STATUSES_BY_KIND,
  cardColor,
  costEntries,
  STATUS_LABEL,
  brl,
  dateBr,
  dayMonthBr,
  entryMoves,
  defaultChoice,
  estimateNet,
  guessProLaboreCategory,
  isBarterReceipt,
  isCardReceipt,
  moneyField,
  parseMoney,
  isDone,
  monthEntries,
  monthName,
  parseYm,
  type WaitingBarterProduct,
  type EntryKind,
  type CostLine,
  type EntryStatus,
  type FinEntry,
  type FinFundMove,
  type ReceiptChoice,
  type SystemReceipt,
} from '../domain/finance'
import { useRun } from './use-run'
import { Drawer, EmptyCta, Field, StatusPill, type Ctx } from './shared'
import { SplitDrawer } from './Split'
import { useFinance } from './finance-context'

type TypeTab = 'todos' | EntryKind | 'fundos'
/** Visão "Fundos": o que foi enviado à caixinha, resgatado, reservado (ainda na conta) e os ajustes de saldo. */
type MoveClass = 'enviado' | 'resgate' | 'programado' | 'reservado' | 'ajuste'
const moveClass = (m: FinFundMove): MoveClass =>
  m.kind !== 'movimento'
    ? 'ajuste'
    : m.status === 'reservado'
      ? 'reservado'
      : m.status === 'programado'
        ? 'programado'
        : m.amount_cents < 0
          ? 'resgate'
          : 'enviado'
const MOVE_LABEL: Record<MoveClass, string> = {
  enviado: 'Enviado',
  resgate: 'Resgate',
  programado: 'Resgate programado',
  reservado: 'Reservado',
  ajuste: 'Ajuste',
}
const KIND_LABEL: Record<string, string> = {
  abertura: 'Abertura',
  rendimento: 'Rendimento',
  ajuste: 'Ajuste',
}

export function Entries({ data, ym, canEdit, notify, reload, openEntry, goto }: Ctx) {
  const fin = useFinance()
  const [type, setType] = useState<TypeTab>('todos')
  const [status, setStatus] = useState<'' | EntryStatus>('')
  const [category, setCategory] = useState('')
  const [account, setAccount] = useState('')
  const [q, setQ] = useState('')
  const [withCards, setWithCards] = useState(false)
  const [fundId, setFundId] = useState('')
  const [moveKind, setMoveKind] = useState<'' | MoveClass>('')
  const [importing, setImporting] = useState(false)
  const [splitting, setSplitting] = useState<FinEntry | null>(null)
  const catName = useMemo(() => new Map(data.categories.map((c) => [c.id, c.name])), [data.categories])
  const accName = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts])
  const { run } = useRun(notify, reload)

  const accKind = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.kind])), [data.accounts])
  // Com "itens de cartão" ligado, o pagamento de cada fatura é aberto nos itens dela, no dia em que o dinheiro
  // saiu da conta: o total continua igual ao das saídas do mês. Os itens só se editam em Cartões.
  const all = useMemo<CostLine[]>(() => {
    const cash = monthEntries(data, ym)
    if (!withCards) return cash
    return [...cash.filter((e) => e.kind === 'entrada'), ...costEntries(data, ym)]
  }, [data, ym, withCards])
  const aporteIds = useMemo(
    () => new Set(data.categories.filter((c) => c.is_aporte).map((c) => c.id)),
    [data.categories],
  )
  const cardList = useMemo(() => data.accounts.filter((a) => a.kind === 'cartao'), [data.accounts])
  const hasCards = useMemo(
    () => data.accounts.some((a) => a.kind === 'cartao' && !a.archived_at),
    [data.accounts],
  )
  // Categorias e status só do tipo escolhido: entrada e saída têm listas diferentes (e nomes repetidos).
  const catOptions = useMemo(
    () =>
      data.categories.filter(
        (c) =>
          (!c.archived_at || c.id === category) && (type === 'todos' || type === 'fundos' || c.kind === type),
      ),
    [data.categories, type, category],
  )
  const statusOptions = useMemo(
    () =>
      (Object.keys(STATUS_LABEL) as EntryStatus[]).filter(
        (s) => type === 'todos' || type === 'fundos' || STATUSES_BY_KIND[type].includes(s),
      ),
    [type],
  )
  function pickType(next: TypeTab) {
    setType(next)
    if (next !== 'fundos') {
      setFundId('')
      setMoveKind('')
    }
    if (next === 'fundos') {
      setStatus('')
      setCategory('')
      setAccount('')
      return
    }
    if (next === 'todos') return
    if (status && !STATUSES_BY_KIND[next].includes(status)) setStatus('')
    if (category && data.categories.find((c) => c.id === category)?.kind !== next) setCategory('')
  }
  const rows = useMemo(() => {
    if (type === 'fundos') return []
    const needle = q.trim().toLowerCase()
    return all
      .filter(
        (e) =>
          (type === 'todos' || e.kind === type) &&
          (!status || e.status === status) &&
          (!category || e.category_id === category) &&
          (!account || e.account_id === account),
      )
      .filter(
        (e) =>
          !needle ||
          e.description.toLowerCase().includes(needle) ||
          (catName.get(e.category_id ?? '') ?? '').toLowerCase().includes(needle),
      )
      .sort((a, b) => a.entry_date.localeCompare(b.entry_date) || a.description.localeCompare(b.description))
  }, [all, type, status, category, account, q, catName])

  const sum = (f: (e: FinEntry) => boolean) => rows.filter(f).reduce((a, e) => a + e.amount_cents, 0)
  const filtered = !!(status || category || account || q.trim() || fundId || moveKind)
  const anyFilter = filtered || type !== 'todos'
  const sumIn = rows.filter((e) => e.kind === 'entrada').reduce((a, e) => a + e.amount_cents, 0)
  const sumOut = rows.filter((e) => e.kind === 'saida').reduce((a, e) => a + e.amount_cents, 0)
  // Movimentos de fundos do mês (enviado à caixinha = saída de fundo; resgate = entrada de fundo).
  // Não são lançamentos: não entram em faturamento, categorias nem filtros de status/conta.
  const fundName = useMemo(() => new Map(data.funds.map((f) => [f.id, f.name])), [data.funds])
  const inFunds = type === 'fundos'
  const fundRows = useMemo(() => {
    if (status || category || account) return []
    const needle = q.trim().toLowerCase()
    if (inFunds)
      return data.moves
        .filter(
          (m) =>
            m.move_date.startsWith(ym) &&
            (!fundId || m.fund_id === fundId) &&
            (!moveKind || moveClass(m) === moveKind),
        )
        .filter(
          (m) =>
            !needle ||
            m.description.toLowerCase().includes(needle) ||
            (fundName.get(m.fund_id) ?? '').toLowerCase().includes(needle),
        )
        .sort((a, b) => a.move_date.localeCompare(b.move_date) || a.description.localeCompare(b.description))
    return data.moves
      .filter((m) => m.status === 'aplicado' && m.affects_cash && m.move_date.startsWith(ym))
      .filter((m) => type === 'todos' || (type === 'entrada' ? m.amount_cents < 0 : m.amount_cents > 0))
      .filter(
        (m) =>
          !needle ||
          m.description.toLowerCase().includes(needle) ||
          (fundName.get(m.fund_id) ?? '').toLowerCase().includes(needle),
      )
      .sort((a, b) => a.move_date.localeCompare(b.move_date))
  }, [data.moves, ym, type, status, category, account, q, fundName, inFunds, fundId, moveKind])
  const redeemed = fundRows.filter((m) => moveClass(m) === 'resgate').reduce((a, m) => a - m.amount_cents, 0)
  const sentOut = fundRows.filter((m) => moveClass(m) === 'enviado').reduce((a, m) => a + m.amount_cents, 0)
  const scheduledSum = fundRows
    .filter((m) => moveClass(m) === 'programado')
    .reduce((a, m) => a - m.amount_cents, 0)
  const reservedSum = fundRows
    .filter((m) => moveClass(m) === 'reservado')
    .reduce((a, m) => a + m.amount_cents, 0)
  const contas = data.accounts.filter(
    (a) =>
      (a.kind === 'conta' || (withCards && a.kind === 'cartao')) && !(a.kind === 'cartao' && a.archived_at),
  )
  const cardTotal = rows
    .filter((e) => accKind.get(e.account_id) === 'cartao')
    .reduce((a, e) => a + e.amount_cents, 0)

  if (!data.entries.length)
    return (
      <EmptyCta
        title="Nenhum lançamento ainda"
        text="Comece registrando uma entrada ou saída, ou importe um extrato do banco na aba Extratos e conciliação."
        action={
          canEdit ? (
            <div className="fin-actions">
              <button type="button" className="btn btn-primary btn-sm" onClick={() => openEntry()}>
                + Lançamento
              </button>
              {fin.receiptsAvailable && (
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setImporting(true)}>
                  Importar recebimentos do sistema
                </button>
              )}
              {importing && (
                <ImportReceipts
                  data={data}
                  notify={notify}
                  reload={reload}
                  goto={goto}
                  onClose={() => setImporting(false)}
                />
              )}
            </div>
          ) : undefined
        }
      />
    )

  return (
    <>
      <div className="fin-toolbar">
        <div className="segmented fin-seg" role="group" aria-label="Tipo">
          {(
            [
              ['todos', 'Todos'],
              ['entrada', 'Entradas'],
              ['saida', 'Saídas'],
              ['fundos', 'Fundos'],
            ] as const
          ).map(([k, l]) => (
            <button
              key={k}
              type="button"
              className={type === k ? 'is-active' : ''}
              onClick={() => pickType(k)}
              aria-pressed={type === k}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="fin-totals">
          {inFunds ? (
            <>
              <span>
                Enviado ao fundo <b>{brl(sentOut)}</b>
              </span>
              <span>
                Resgatado <b className="is-ok">{brl(redeemed)}</b>
              </span>
              {reservedSum > 0 && (
                <span>
                  Reservado (ainda na conta) <b className="is-warn">{brl(reservedSum)}</b>
                </span>
              )}
              {scheduledSum > 0 && (
                <span>
                  Resgate programado <b className="is-warn">{brl(scheduledSum)}</b>
                </span>
              )}
            </>
          ) : (
            <>
              <span>
                Recebido <b className="is-ok">{brl(sum((e) => e.kind === 'entrada' && isDone(e.status)))}</b>
              </span>
              <span>
                A receber{' '}
                <b className="is-warn">{brl(sum((e) => e.kind === 'entrada' && !isDone(e.status)))}</b>
              </span>
              <span>
                Pago <b>{brl(sum((e) => e.kind === 'saida' && isDone(e.status)))}</b>
              </span>
              <span>
                Em aberto{' '}
                <b className="is-danger">{brl(sum((e) => e.kind === 'saida' && !isDone(e.status)))}</b>
              </span>
              {withCards && cardTotal !== 0 && (
                <span>
                  Destes, no cartão <b>{brl(cardTotal)}</b>
                </span>
              )}
              {redeemed > 0 && (
                <span>
                  Resgates de fundos <b className="is-ok">{brl(redeemed)}</b>
                </span>
              )}
              {sentOut > 0 && (
                <span>
                  Enviado a fundos <b>{brl(sentOut)}</b>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      <div className="fin-filters">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar descrição ou categoria"
          aria-label="Buscar"
        />
        {inFunds && (
          <>
            <select value={fundId} onChange={(e) => setFundId(e.target.value)} aria-label="Fundo">
              <option value="">Todos os fundos</option>
              {data.funds.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
            <select
              value={moveKind}
              onChange={(e) => setMoveKind(e.target.value as '' | MoveClass)}
              aria-label="Tipo de movimento"
            >
              <option value="">Todos os movimentos</option>
              <option value="enviado">Enviados à caixinha</option>
              <option value="resgate">Resgates</option>
              <option value="programado">Resgates programados (ainda não feitos)</option>
              <option value="reservado">Reservados (ainda na conta)</option>
              <option value="ajuste">Aberturas e ajustes de saldo</option>
            </select>
          </>
        )}
        {!inFunds && (
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value as '' | EntryStatus)}
            aria-label="Status"
          >
            <option value="">Todos os status</option>
            {statusOptions.map((s) => (
              <option key={s} value={s}>
                {STATUS_LABEL[s]}
              </option>
            ))}
          </select>
        )}
        {!inFunds && (
          <select value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Categoria">
            <option value="">Todas as categorias</option>
            {type === 'todos'
              ? (['entrada', 'saida'] as const).map((k) => (
                  <optgroup key={k} label={k === 'entrada' ? 'Entradas' : 'Saídas'}>
                    {catOptions
                      .filter((c) => c.kind === k)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </optgroup>
                ))
              : catOptions.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
          </select>
        )}
        {!inFunds && contas.length > 1 && (
          <select value={account} onChange={(e) => setAccount(e.target.value)} aria-label="Conta">
            <option value="">Todas as contas</option>
            {contas.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
        )}
        {!inFunds && hasCards && (
          <label
            className="fin-check"
            title="Abre o pagamento de cada fatura nos itens dela, cada um na sua categoria. Para editar, use a aba Cartões."
          >
            <input
              type="checkbox"
              checked={withCards}
              onChange={(e) => {
                setWithCards(e.target.checked)
                setAccount('')
              }}
            />
            Incluir itens de cartão
          </label>
        )}
        {filtered && (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              setStatus('')
              setCategory('')
              setAccount('')
              setQ('')
              setFundId('')
              setMoveKind('')
            }}
          >
            Limpar filtros
          </button>
        )}
        {canEdit && fin.receiptsAvailable && (
          <button
            type="button"
            className="btn btn-ghost btn-sm fin-import-btn"
            onClick={() => setImporting(true)}
          >
            Importar recebimentos do sistema
          </button>
        )}
      </div>

      {inFunds && (
        <div className="fin-filter-sum" role="status" aria-label="Soma do filtro">
          <span className="fin-filter-sum-title">
            Soma do filtro · {fundRows.length} {fundRows.length === 1 ? 'movimento' : 'movimentos'}
          </span>
          <span>
            Enviado <b>{brl(sentOut)}</b>
          </span>
          <span>
            Resgatado <b className="is-ok">{brl(redeemed)}</b>
          </span>
          <span>
            Efeito no caixa{' '}
            <b className={redeemed - sentOut < 0 ? 'is-danger' : 'is-ok'}>{brl(redeemed - sentOut)}</b>
          </span>
          {reservedSum > 0 && (
            <span>
              Reservado <b>{brl(reservedSum)}</b>
            </span>
          )}
          {scheduledSum > 0 && (
            <span>
              Resgate programado <b className="is-warn">{brl(scheduledSum)}</b>
            </span>
          )}
        </div>
      )}
      {anyFilter && !inFunds && (
        <div className="fin-filter-sum" role="status" aria-label="Soma do filtro">
          <span className="fin-filter-sum-title">
            Soma do filtro · {rows.length} {rows.length === 1 ? 'lançamento' : 'lançamentos'}
          </span>
          <span>
            Entradas <b className="is-ok">{brl(sumIn)}</b>
          </span>
          <span>
            Saídas <b>{brl(sumOut)}</b>
          </span>
          <span>
            Resultado <b className={sumIn - sumOut < 0 ? 'is-danger' : 'is-ok'}>{brl(sumIn - sumOut)}</b>
          </span>
        </div>
      )}

      {rows.length === 0 && fundRows.length === 0 ? (
        <p className="muted fin-empty-line">
          {inFunds
            ? 'Nenhum movimento de fundo com esses filtros neste mês.'
            : all.length
              ? 'Nenhum lançamento com esses filtros.'
              : 'Nenhum lançamento neste mês.'}
        </p>
      ) : (
        <div className="fin-table" role="table" aria-label="Lançamentos do mês">
          <div className="fin-tr fin-th" role="row">
            <span role="columnheader">Dia</span>
            <span role="columnheader">Descrição</span>
            <span role="columnheader">Status</span>
            <span role="columnheader" className="is-right">
              Valor
            </span>
          </div>
          {rows.map((e) => {
            const line = e as CostLine
            const onCard = !!line.origin
            const card = onCard ? cardList.find((a) => a.id === e.account_id) : undefined
            const tone = card ? cardColor(card, cardList) : undefined
            return (
              <div
                key={`${e.id}:${line.origin?.paymentId ?? ''}`}
                className={`fin-tr ${onCard ? 'fin-tr--card-item' : ''}`}
                style={tone ? ({ '--card-color': tone } as CSSProperties) : undefined}
                role="row"
              >
                <span className="fin-day" role="cell">
                  {e.entry_date.slice(8, 10)}
                </span>
                <button
                  type="button"
                  className="fin-desc"
                  role="cell"
                  onClick={() => (onCard ? goto('cartoes') : openEntry({ entry: e }))}
                  title={
                    onCard ? 'Item de uma fatura paga neste mês: edite na aba Cartões' : 'Editar lançamento'
                  }
                >
                  <b>{e.description}</b>
                  <small>
                    {onCard && (
                      <span className="fin-card-tag" title={`Cartão ${card?.name ?? ''}`}>
                        <i aria-hidden />
                        {card?.name}
                      </span>
                    )}
                    {[
                      e.kind === 'entrada' ? 'Entrada' : 'Saída',
                      catName.get(e.category_id ?? '') ?? 'Sem categoria',
                      onCard
                        ? `compra em ${dayMonthBr(line.origin!.purchasedOn)} · fatura de ${monthName(parseYm(line.origin!.invoiceYm).m).toLowerCase()}${e.personal ? ' · pessoal' : ''}`
                        : accName.get(e.account_id),
                      e.payment_method,
                      e.installments_total ? `parc. ${e.installment_no}/${e.installments_total}` : '',
                      e.invoice_issued === true ? 'NF emitida' : e.invoice_issued === false ? 'sem NF' : '',
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                    {e.bank_description && e.bank_description !== e.description ? (
                      <span className="fin-bank-text" title="Texto que o banco escreveu">
                        Extrato: {e.bank_description}
                      </span>
                    ) : null}
                  </small>
                </button>
                <span role="cell" className="fin-status-cell">
                  {e.kind === 'entrada' && e.category_id && aporteIds.has(e.category_id) && (
                    <span className="fin-pill fin-pill--danger" title="Aporte: dinheiro de fora da empresa">
                      Aporte
                    </span>
                  )}
                  <StatusPill
                    entry={e}
                    disabled={!canEdit || onCard}
                    onClick={
                      canEdit && !onCard
                        ? () => run(() => fin.setEntryStatus(e.id, STATUS_CYCLE[e.status]))
                        : undefined
                    }
                  />
                  {e.kind === 'entrada' && !onCard && (canEdit || entryMoves(data, e.id).length > 0) && (
                    <SplitPill data={data} entry={e} canEdit={canEdit} onOpen={() => setSplitting(e)} />
                  )}
                </span>
                <span
                  className={`fin-amount ${e.kind === 'entrada' || e.amount_cents < 0 ? 'is-ok' : ''}`}
                  role="cell"
                  title={e.amount_cents < 0 ? 'Crédito/estorno: abate a fatura' : undefined}
                >
                  {e.kind === 'entrada' || e.amount_cents < 0 ? '+ ' : '− '}
                  {brl(e.amount_cents).replace('−', '')}
                </span>
              </div>
            )
          })}
          {fundRows.map((m) => {
            const cls = moveClass(m)
            const cash = cls === 'enviado' || cls === 'resgate'
            const label = cls === 'ajuste' ? (KIND_LABEL[m.kind] ?? 'Ajuste') : MOVE_LABEL[cls]
            return (
              <div key={`fm-${m.id}`} className="fin-tr fin-tr--fund" role="row">
                <span className="fin-day" role="cell">
                  {m.move_date.slice(8, 10)}
                </span>
                <button
                  type="button"
                  className="fin-desc"
                  role="cell"
                  onClick={() => goto('fundos')}
                  title="Ver em Fundos"
                >
                  <b>{m.description}</b>
                  <small>
                    {cls === 'resgate'
                      ? 'Resgate de fundo'
                      : cls === 'enviado'
                        ? 'Envio a fundo'
                        : cls === 'reservado'
                          ? 'Separado da venda, ainda na conta'
                          : cls === 'programado'
                            ? 'Resgate previsto, ainda não feito'
                            : `${label} de saldo do fundo`}{' '}
                    · {fundName.get(m.fund_id)} · {cash ? 'não conta como faturamento' : 'não mexe no caixa'}
                  </small>
                </button>
                <span role="cell">
                  <span
                    className={`fin-pill ${cls === 'reservado' || cls === 'programado' ? 'fin-pill--warn' : 'fin-pill--info'}`}
                  >
                    {cls === 'enviado' ? 'Fundo' : label}
                  </span>
                </span>
                <span className={`fin-amount ${cls === 'resgate' ? 'is-ok' : ''}`} role="cell">
                  {cash ? (m.amount_cents < 0 ? '+ ' : '− ') : ''}
                  {brl(cash ? Math.abs(m.amount_cents) : m.amount_cents).replace('−', cash ? '' : '−')}
                </span>
              </div>
            )
          })}
        </div>
      )}
      <p className="af-hint fin-foot">
        {inFunds
          ? 'Movimentos de fundos do mês. Enviado e resgate mexem no caixa; reservado ainda está na conta; resgate programado é só previsão; abertura, rendimento e ajuste só acertam o saldo do fundo. Para editar, use a aba Fundos e reservas.'
          : withCards
            ? 'Vale quando o dinheiro sai da conta: a fatura paga no mês aparece aberta nos itens dela, no dia do pagamento (a data da compra está em cada item). O total é o das saídas do mês. Itens de cartão só se editam na aba Cartões.'
            : 'Mostrando lançamentos de contas correntes. As compras de cartão ficam na aba Cartões e entram aqui quando a fatura é paga (ou marque “Incluir itens de cartão”).'}
      </p>
      {importing && (
        <ImportReceipts
          data={data}
          notify={notify}
          reload={reload}
          goto={goto}
          onClose={() => setImporting(false)}
        />
      )}
      {splitting && (
        <SplitDrawer
          data={data}
          entry={splitting}
          notify={notify}
          reload={reload}
          onClose={() => setSplitting(null)}
        />
      )}
    </>
  )
}

/** Indica (e abre) a separação de fundos de uma venda. */
function SplitPill({
  data,
  entry,
  canEdit,
  onOpen,
}: {
  data: Ctx['data']
  entry: FinEntry
  canEdit: boolean
  onOpen: () => void
}) {
  const moves = entryMoves(data, entry.id)
  const total = moves.reduce((a, m) => a + m.amount_cents, 0)
  const pending = moves.some((m) => m.status === 'reservado')
  if (!moves.length && !canEdit) return null
  return (
    <button
      type="button"
      className={`fin-pill fin-pill--${moves.length ? (pending ? 'warn' : 'ok') : 'neutral'} fin-split-pill`}
      onClick={onOpen}
      disabled={!canEdit && !moves.length}
      title={
        moves.length
          ? pending
            ? 'Separado e ainda na conta. Clique para ajustar.'
            : 'Separado e enviado às caixinhas.'
          : 'Separar fundos desta venda'
      }
    >
      {moves.length ? `Separado ${brl(total)}` : 'Separar fundos'}
    </button>
  )
}

/**
 * Recebimentos de clientes registrados no módulo de recebimentos (ReceiptsSource) que ainda não viraram lançamento.
 * Pagamento de cartão pergunta como entra no caixa — valor total ou parcelado — e o valor líquido, porque o link de
 * cartão desconta as taxas do provedor.
 */
function ImportReceipts({
  data,
  notify,
  reload,
  goto,
  onClose,
}: {
  data: Ctx['data']
  notify: Ctx['notify']
  reload: () => void
  goto: Ctx['goto']
  onClose: () => void
}) {
  const fin = useFinance()
  const [items, setItems] = useState<SystemReceipt[] | null>(null)
  const [waiting, setWaiting] = useState<WaitingBarterProduct[]>([])
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [choices, setChoices] = useState<Record<string, ReceiptChoice>>({})
  const [netText, setNetText] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState<Set<string>>(new Set())
  const [accountId, setAccountId] = useState(
    data.accounts.find((a) => a.kind === 'conta' && !a.archived_at)?.id ?? '',
  )
  const [categoryId, setCategoryId] = useState('')
  // Permuta: o produto recebido entra como faturamento e, ao mesmo tempo, como pró-labore em produtos (sem mexer no caixa).
  const outCats = data.categories.filter((c) => c.kind === 'saida' && !c.archived_at && !c.settles_card)
  const [proLaboreId, setProLaboreId] = useState(() => guessProLaboreCategory(data.categories))
  // Segmento de cada recebimento: o de cima é o padrão (aplica a todos), cada linha pode ter o seu.
  const [rowCat, setRowCat] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<{
    account?: string
    category?: string
    proLabore?: string
    rows: Record<string, string>
    cats: Record<string, string>
  }>({ rows: {}, cats: {} })
  const { busy, run } = useRun(notify, reload)
  const cats = data.categories.filter((c) => c.kind === 'entrada' && !c.archived_at)

  useEffect(() => {
    fin
      .waitingBarterProducts()
      .then(setWaiting)
      .catch(() => {})
    fin
      .pendingSystemReceipts(data.entries)
      .then((r) => {
        setItems(r)
        setPicked(new Set(r.map((x) => x.key)))
        setChoices(Object.fromEntries(r.map((x) => [x.key, defaultChoice(x)])))
        setNetText(
          Object.fromEntries(
            r.filter(isCardReceipt).map((x) => [x.key, moneyField(defaultChoice(x).net_cents)]),
          ),
        )
      })
      .catch((e) => {
        notify('error', e instanceof Error ? e.message : 'Não foi possível ler os pagamentos.')
        onClose()
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const setChoice = (r: SystemReceipt, patch: Partial<ReceiptChoice>) => {
    const next = { ...choices[r.key]!, ...patch }
    // Mudou o nº de parcelas e o valor ainda não foi mexido à mão: recalcula o líquido pela taxa daquele parcelamento.
    if (patch.n !== undefined && !touched.has(r.key)) {
      next.net_cents = estimateNet(r, next.n).net_cents
      setNetText((t) => ({ ...t, [r.key]: moneyField(next.net_cents) }))
    }
    setChoices((c) => ({ ...c, [r.key]: next }))
    setErrors((e) => ({ ...e, rows: { ...e.rows, [r.key]: '' } }))
  }
  const editNet = (r: SystemReceipt, text: string) => {
    setNetText((t) => ({ ...t, [r.key]: text }))
    setTouched((t) => new Set(t).add(r.key))
    const cents = parseMoney(text)
    if (cents !== null) setChoices((c) => ({ ...c, [r.key]: { ...c[r.key]!, net_cents: cents } }))
    setErrors((e) => ({ ...e, rows: { ...e.rows, [r.key]: '' } }))
  }

  async function submit() {
    const e: typeof errors = { rows: {}, cats: {} }
    if (!accountId) e.account = 'Escolha em qual conta o dinheiro entrou.'
    if (!cats.length) e.category = 'Cadastre ao menos um segmento de entrada em Cadastros.'
    const chosen = (items ?? []).filter((i) => picked.has(i.key))
    for (const r of chosen) if (!rowCat[r.key]) e.cats[r.key] = 'Escolha o segmento deste recebimento.'
    if (chosen.some(isBarterReceipt) && !proLaboreId)
      e.proLabore = 'Escolha a categoria de saída do pró-labore em produtos (ou cadastre uma em Cadastros).'
    for (const r of chosen.filter(isCardReceipt)) {
      const c = choices[r.key]!
      const cents = parseMoney(netText[r.key] ?? '')
      if (!cents || cents <= 0)
        e.rows[r.key] = 'Informe quanto entra no caixa (valor já sem as taxas do cartão).'
      else if (cents > r.amount_cents * 1.5)
        e.rows[r.key] = 'Esse valor está muito acima da venda. Confira o valor líquido que caiu na conta.'
      else if (c.mode === 'parcelado' && !(c.n >= 2 && c.n <= 24))
        e.rows[r.key] = 'Parcelado: informe entre 2 e 24 parcelas.'
    }
    setErrors(e)
    if (
      e.account ||
      e.category ||
      e.proLabore ||
      Object.values(e.rows).some(Boolean) ||
      Object.values(e.cats).some(Boolean)
    )
      return
    const ready = chosen.map((receipt) => ({
      receipt,
      categoryId: rowCat[receipt.key] ?? '',
      proLaboreCategoryId: proLaboreId,
      choice: isCardReceipt(receipt)
        ? { ...choices[receipt.key]!, net_cents: parseMoney(netText[receipt.key] ?? '') ?? 0 }
        : choices[receipt.key]!,
    }))
    if (
      await run(
        () => fin.importSystemReceipts(ready, accountId),
        `${chosen.length} recebimento${chosen.length === 1 ? '' : 's'} importado${chosen.length === 1 ? '' : 's'}.`,
      )
    )
      onClose()
  }

  return (
    <Drawer
      title="Importar recebimentos do sistema"
      onClose={onClose}
      footer={
        <>
          <span className="fin-spacer" />
          <button type="button" className="btn btn-ghost btn-sm" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={submit}
            disabled={busy || !items?.length || picked.size === 0}
          >
            {busy ? 'Importando…' : `Importar ${picked.size || ''}`.trim()}
          </button>
        </>
      }
    >
      <p className="af-note">
        Traz o que já está pago no módulo de recebimentos como entradas recebidas. Cada pagamento só é
        importado uma vez. Nos de cartão, você escolhe se entra o valor total ou parcelado e confere o valor
        sem as taxas.
      </p>
      {waiting.length > 0 && (
        <div className="form-alert form-alert--warn" role="status">
          <p>
            <strong>Permuta aguardando o produto</strong> (não aparece abaixo porque ainda não tem data de
            recebimento):
          </p>
          <ul>
            {waiting.map((w) => (
              <li key={w.key}>
                {w.label} · {brl(w.amount_cents)}
              </li>
            ))}
          </ul>
          <p>
            Marque a data de recebimento do produto no módulo de recebimentos e volte aqui: o produto passa a
            ser importado como entrada + pró-labore em produtos.
          </p>
        </div>
      )}
      {items === null ? (
        <p className="muted">Procurando pagamentos…</p>
      ) : items.length === 0 ? (
        <p className="muted">Todos os pagamentos confirmados já estão lançados.</p>
      ) : (
        <>
          <div className="fin-grid2">
            <Field label="Conta de destino" required error={errors.account}>
              <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="">Selecione…</option>
                {data.accounts
                  .filter((a) => a.kind === 'conta' && !a.archived_at)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field
              label="Segmento de todos"
              hint="Cada recebimento pode ter o seu segmento: use este para aplicar o mesmo a todos e ajuste só os diferentes abaixo."
              error={errors.category}
            >
              <select
                value={categoryId}
                aria-label="Segmento de todos"
                onChange={(e) => {
                  setCategoryId(e.target.value)
                  setRowCat(Object.fromEntries((items ?? []).map((i) => [i.key, e.target.value])))
                  setErrors((x) => ({ ...x, cats: {} }))
                }}
              >
                <option value="">Selecione…</option>
                {cats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          {!cats.length && (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                onClose()
                goto('cadastros')
              }}
            >
              Ir para Cadastros
            </button>
          )}
          {items.some((i) => picked.has(i.key) && isBarterReceipt(i)) && (
            <Field
              label="Categoria do pró-labore em produtos"
              required
              error={errors.proLabore}
              hint="Permuta: cada produto recebido gera duas linhas de mesmo valor, a venda (faturamento) e esta saída de pró-labore em produtos. O saldo do caixa não muda."
            >
              <select
                value={proLaboreId}
                aria-label="Categoria do pró-labore em produtos"
                onChange={(e) => {
                  setProLaboreId(e.target.value)
                  setErrors((x) => ({ ...x, proLabore: '' }))
                }}
              >
                <option value="">Selecione…</option>
                {outCats.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <div className="fin-pick fin-pick--tall">
            {items.map((i) => {
              const on = picked.has(i.key)
              const c = choices[i.key]
              const est = c && isCardReceipt(i) ? estimateNet(i, c.n) : null
              return (
                <div key={i.key} className="fin-pick-item" data-key={i.key}>
                  <label className="fin-pick-row">
                    <input
                      type="checkbox"
                      checked={on}
                      onChange={(e) =>
                        setPicked((p) => {
                          const n = new Set(p)
                          if (e.target.checked) n.add(i.key)
                          else n.delete(i.key)
                          return n
                        })
                      }
                    />
                    <span>
                      <b>{i.label}</b>
                      <small>
                        {dateBr(i.paid_on)} ·{' '}
                        {i.method === 'cartao'
                          ? i.installments > 1
                            ? `Cartão em ${i.installments}x`
                            : 'Cartão'
                          : i.method === 'pix'
                            ? 'PIX'
                            : i.method === 'manual'
                              ? 'Confirmado à mão'
                              : i.method === 'permuta'
                                ? 'Permuta: produto recebido'
                                : 'Pagamento'}
                      </small>
                    </span>
                    <b>{brl(i.amount_cents)}</b>
                  </label>
                  {on && (
                    <div className="fin-pick-seg">
                      <Field label="Segmento" required error={errors.cats[i.key]}>
                        <select
                          value={rowCat[i.key] ?? ''}
                          aria-label={`Segmento de ${i.label}`}
                          onChange={(e) => {
                            setRowCat((m) => ({ ...m, [i.key]: e.target.value }))
                            setErrors((x) => ({ ...x, cats: { ...x.cats, [i.key]: '' } }))
                          }}
                        >
                          <option value="">Selecione…</option>
                          {cats.map((cat) => (
                            <option key={cat.id} value={cat.id}>
                              {cat.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </div>
                  )}
                  {on && c && est && (
                    <div
                      className="fin-pick-card"
                      role="group"
                      aria-label={`Como lançar o cartão de ${i.label}`}
                    >
                      <p className="fin-pick-q">Pagamento no cartão: como esse dinheiro entra no caixa?</p>
                      <div className="fin-pick-modes">
                        <label>
                          <input
                            type="radio"
                            name={`m-${i.key}`}
                            checked={c.mode === 'total'}
                            onChange={() => setChoice(i, { mode: 'total' })}
                          />{' '}
                          Valor total de uma vez
                        </label>
                        <label>
                          <input
                            type="radio"
                            name={`m-${i.key}`}
                            checked={c.mode === 'parcelado'}
                            onChange={() => setChoice(i, { mode: 'parcelado' })}
                          />{' '}
                          Parcelado, uma parcela por mês
                        </label>
                        {c.mode === 'parcelado' && (
                          <label className="fin-pick-n">
                            Parcelas
                            <input
                              type="number"
                              min={2}
                              max={24}
                              value={c.n}
                              aria-label={`Número de parcelas de ${i.label}`}
                              onChange={(e) =>
                                setChoice(i, { n: Math.max(1, Math.min(24, Number(e.target.value) || 1)) })
                              }
                            />
                          </label>
                        )}
                      </div>
                      <Field
                        label="Valor que entra no caixa (já sem as taxas)"
                        error={errors.rows[i.key]}
                        hint={
                          est.fee_pct !== null
                            ? `Taxa de ${est.fee_pct.toLocaleString('pt-BR')}% do provedor já descontada${est.charged_cents !== i.amount_cents ? ` (cliente pagou ${brl(est.charged_cents)})` : ''}. Confira com o que caiu na conta.`
                            : 'Taxa do provedor não cadastrada: este é o valor da venda. Se o link de cartão descontou taxas, corrija para o valor líquido.'
                        }
                      >
                        <input
                          inputMode="decimal"
                          value={netText[i.key] ?? ''}
                          onChange={(e) => editNet(i, e.target.value)}
                          aria-label={`Valor líquido de ${i.label}`}
                        />
                      </Field>
                      {c.mode === 'parcelado' && c.n >= 2 && parseMoney(netText[i.key] ?? '') ? (
                        <small className="muted">
                          {c.n} entradas de {brl(Math.floor((parseMoney(netText[i.key] ?? '') ?? 0) / c.n))},
                          a primeira 30 dias após o pagamento; as que ainda não chegaram ficam “a receber”.
                        </small>
                      ) : null}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        </>
      )}
    </Drawer>
  )
}
