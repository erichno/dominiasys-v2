import { Link } from 'react-router-dom'
import { useValuesPrivacy } from '@/shared/kernel/privacy'
import { brl, dayMonthBr, monthLabel, todayIso } from '../domain/finance'
import { useFinance } from './finance-context'
import { useHomeFinance } from './home-store'

/** Home do painel · coluna lateral: o que entrou de clientes e o que a empresa pagou no mês. */
export default function HomeMonth() {
  const fin = useFinance()
  const { mask } = useValuesPrivacy()
  const { loaded, error, paid, due, received, receivedError, retry } = useHomeFinance()
  const today = todayIso()
  const paidTotal = paid.reduce((a, p) => a + p.amount_cents, 0)
  const monthTotal = paid.length + due.filter((p) => p.entry_date.slice(0, 7) === today.slice(0, 7)).length
  return (
    <section className="dash-card" aria-labelledby="dash-month-h">
      <div className="dash-card-head">
        <h2 id="dash-month-h">Pagamentos realizados</h2>
        <span className="dash-muted">{monthLabel(today.slice(0, 7)).split(' de ')[0]!.toLowerCase()}</span>
      </div>
      {error ? (
        <p className="dash-inline-error" role="alert">
          {error}{' '}
          <button type="button" className="dash-link" onClick={() => void retry()}>
            Tentar de novo
          </button>
        </p>
      ) : (
        <>
          <div className={`dash-tiles${fin.receiptsAvailable ? '' : ' is-single'}`}>
            {fin.receiptsAvailable && (
              <div className="dash-tile">
                <span>Recebidos de clientes</span>
                <strong>{received ? mask(brl(received.total_cents)) : loaded ? '—' : '–'}</strong>
                {receivedError ? (
                  <small className="is-error">{receivedError}</small>
                ) : (
                  <small className={received?.in_review ? 'is-gold' : undefined}>
                    {received
                      ? received.in_review
                        ? `${received.in_review} comprovante${received.in_review === 1 ? '' : 's'} a conferir`
                        : `${received.count} pagamento${received.count === 1 ? '' : 's'} no mês`
                      : 'Carregando…'}
                  </small>
                )}
              </div>
            )}
            <div className="dash-tile">
              <span>Pagos pela empresa</span>
              <strong>{loaded ? mask(brl(paidTotal)) : '–'}</strong>
              <small>
                {loaded
                  ? `${paid.length} de ${monthTotal} conta${monthTotal === 1 ? '' : 's'} do mês`
                  : 'Carregando…'}
              </small>
            </div>
          </div>
          {paid.slice(0, 4).map((p) => (
            <div key={p.id} className="dash-paid">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                aria-hidden="true"
              >
                <path d="M5 12l5 5L20 7" />
              </svg>
              <span>
                {p.description}
                <small>{dayMonthBr(p.entry_date)}</small>
              </span>
              <b>{mask(brl(p.amount_cents))}</b>
            </div>
          ))}
          {loaded && paid.length === 0 && (
            <p className="dash-muted">Marque uma conta como paga em Pendências e ela aparece aqui.</p>
          )}
          <Link to={`/painel/financas?aba=lancamentos&mes=${today.slice(0, 7)}`} className="dash-more-link">
            Abrir em Finanças
          </Link>
        </>
      )}
    </section>
  )
}
