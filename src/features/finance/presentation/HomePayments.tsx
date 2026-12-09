import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAccess } from '@/features/access-control'
import { useValuesPrivacy } from '@/shared/kernel/privacy'
import { brl, dayMonthBr, monthLabel, todayIso, type DuePayment } from '../domain/finance'
import { useHomeFinance } from './home-store'

const LIMIT = 6

/**
 * Home do painel · dentro de "Pendências": o que há para pagar no mês (e vencidos de meses anteriores), com a ação de
 * marcar como pago ali mesmo. O que muda o caixa continua sendo decidido em Finanças.
 */
export default function HomePayments() {
  const { policy } = useAccess()
  const canEdit = policy.can('financas', 2)
  const { mask } = useValuesPrivacy()
  const { loaded, error, due, retry, payHomeEntry } = useHomeFinance()
  const [busyId, setBusyId] = useState<string | null>(null)
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null)
  const [all, setAll] = useState(false)
  const today = todayIso()
  const total = due.reduce((a, p) => a + p.amount_cents, 0)
  const link = `/painel/financas?aba=lancamentos&mes=${today.slice(0, 7)}`

  async function pay(p: DuePayment) {
    setBusyId(p.id)
    setRowError(null)
    try {
      await payHomeEntry(p.id)
    } catch (e) {
      setRowError({
        id: p.id,
        message: e instanceof Error ? e.message : 'Não foi possível marcar como pago.',
      })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="dash-part" aria-label="A pagar este mês">
      <div className="dash-subhead">
        <span>A pagar este mês · {loaded ? due.length : '–'}</span>
        {loaded && due.length > 0 && <b>{mask(brl(total))}</b>}
      </div>
      {error ? (
        <p className="dash-inline-error" role="alert">
          {error}{' '}
          <button type="button" className="dash-link" onClick={() => void retry()}>
            Tentar de novo
          </button>
        </p>
      ) : !loaded ? (
        <p className="dash-empty" role="status">
          Carregando…
        </p>
      ) : due.length === 0 ? (
        <p className="dash-empty">
          Nenhum pagamento pendente ou programado em {monthLabel(today.slice(0, 7))}.{' '}
          <Link to={link}>Abrir em Finanças</Link>
        </p>
      ) : (
        <>
          {(all ? due : due.slice(0, LIMIT)).map((p) => {
            const isLate = p.entry_date < today
            const days = Math.round(
              (new Date(`${p.entry_date}T12:00:00`).getTime() - new Date(`${today}T12:00:00`).getTime()) /
                86_400_000,
            )
            return (
              <div key={p.id} className={`dash-row${isLate ? ' is-late' : ''}`}>
                <span className="dash-row-day">
                  <b>{dayMonthBr(p.entry_date)}</b>
                  <small>
                    {isLate ? 'vencido' : days === 0 ? 'hoje' : days === 1 ? 'amanhã' : `em ${days} dias`}
                  </small>
                </span>
                <Link to={link} className="dash-row-main" title="Ver em Finanças">
                  <b>{p.description}</b>
                  <small>{[p.category ?? 'Sem categoria', p.account].join(' · ')}</small>
                </Link>
                <span className="dash-row-amount">{mask(brl(p.amount_cents))}</span>
                {canEdit && (
                  <button
                    type="button"
                    className="dash-btn"
                    disabled={busyId === p.id}
                    onClick={() => void pay(p)}
                    aria-label={`Marcar como pago: ${p.description}`}
                  >
                    {busyId === p.id ? 'Salvando…' : 'Marcar pago'}
                  </button>
                )}
                {rowError?.id === p.id && (
                  <p className="dash-row-error" role="alert">
                    {rowError.message}
                  </p>
                )}
              </div>
            )
          })}
          {due.length > LIMIT && (
            <button type="button" className="dash-more" onClick={() => setAll((v) => !v)}>
              {all ? 'Mostrar menos' : `Mostrar os outros ${due.length - LIMIT}`}
            </button>
          )}
        </>
      )}
    </div>
  )
}
