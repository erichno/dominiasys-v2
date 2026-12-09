import { Link } from 'react-router-dom'
import { useValuesPrivacy } from '@/shared/kernel/privacy'
import { brl, dayMonthBr, todayIso } from '../domain/finance'
import { useHomeFinance } from './home-store'

/** Home do painel · faixa de números: quanto falta pagar no mês (inclui vencidos de meses anteriores). */
export default function HomeKpiDue() {
  const { loaded, error, due, retry } = useHomeFinance()
  const { mask } = useValuesPrivacy()
  const today = todayIso()
  const total = due.reduce((a, p) => a + p.amount_cents, 0)
  const next =
    [...due].sort((a, b) => a.entry_date.localeCompare(b.entry_date)).find((p) => p.entry_date >= today) ??
    due[0]
  const late = due.filter((p) => p.entry_date < today).length
  return (
    <div className="dash-kpi">
      <span className="dash-kpi-label">A pagar no mês</span>
      {error && !loaded ? null : (
        <Link
          to={`/painel/financas?aba=lancamentos&mes=${today.slice(0, 7)}`}
          className="dash-kpi-link"
          aria-label="Abrir os pagamentos do mês em Finanças"
        >
          <span className="dash-kpi-value">{loaded ? mask(brl(total)) : '–'}</span>
        </Link>
      )}
      {error ? (
        <span className="dash-kpi-sub is-error" role="alert">
          {error}{' '}
          <button type="button" className="dash-link" onClick={() => void retry()}>
            Tentar de novo
          </button>
        </span>
      ) : (
        <span className="dash-kpi-sub">
          {!loaded
            ? 'Carregando…'
            : due.length === 0
              ? 'Nada em aberto'
              : `${due.length} em aberto${late ? ` · ${late} vencido${late === 1 ? '' : 's'}` : ''} · próximo ${next ? dayMonthBr(next.entry_date) : '—'}`}
        </span>
      )}
    </div>
  )
}
