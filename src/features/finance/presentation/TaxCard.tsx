import { addMonths, brl, brlK, monthName, parseYm, type FinData } from '../domain/finance'
import {
  ANNEX_LABEL,
  FATOR_R_MIN,
  SIMPLES_LIMIT_CENTS,
  SIMPLES_SUBLIMIT_CENTS,
  simplesMonth,
  TAX_REGIME_LABEL,
  withoutInvoice,
} from '../domain/tax'

const pct = (v: number, digits = 2) =>
  `${(v * 100).toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits })}%`

/**
 * Metas · regime tributário. Simples Nacional: RBT12, Fator R, anexo, alíquota efetiva e DAS estimado do mês, teto
 * anual e receitas sem nota fiscal. MEI: o limite anual (como no módulo de referência). Lucro Presumido/Real: só
 * o registro do regime (a apuração fica com o contador).
 */
export function TaxCard({
  data,
  ym,
  ytd,
  onEdit,
}: {
  data: FinData
  ym: string
  ytd: number
  onEdit?: () => void
}) {
  const s = data.settings
  const { m } = parseYm(ym)
  const edit = onEdit && (
    <button type="button" className="link-button" onClick={onEdit}>
      Ajustar regime
    </button>
  )

  if (s.tax_regime === 'mei') {
    const meiPct = s.mei_limit_cents ? ytd / s.mei_limit_cents : 0
    const tone = meiPct > 0.9 ? 'danger' : meiPct > 0.75 ? 'warn' : 'ok'
    return (
      <div className="af-card fin-mei">
        <div className="fin-card-head">
          <h2>Limite anual MEI</h2>
          {edit}
        </div>
        <strong className="fin-mei-val">
          {brl(ytd)} <small>/ {s.mei_limit_cents ? brlK(s.mei_limit_cents) : 'sem limite'}</small>
        </strong>
        <div className="fin-fund-track">
          <i className={`is-${tone}`} style={{ width: `${Math.min(100, meiPct * 100)}%` }} />
        </div>
        <p className="muted fin-note">
          Receita de janeiro a {monthName(m)} ({Math.round(meiPct * 100)}% do limite). Só entradas de
          segmentos que contam como receita entram na soma — aporte, reembolso e rendimento ficam de fora
          (ajuste em Cadastros).
        </p>
      </div>
    )
  }

  if (s.tax_regime !== 'simples') {
    return (
      <div className="af-card fin-mei">
        <div className="fin-card-head">
          <h2>{TAX_REGIME_LABEL[s.tax_regime]}</h2>
          {edit}
        </div>
        <p className="muted fin-note">
          A apuração de {TAX_REGIME_LABEL[s.tax_regime]} (IRPJ, CSLL, PIS, COFINS e ISS) depende da
          contabilidade e não é estimada aqui. Lance as guias pagas na categoria de impostos para elas
          entrarem nos custos.
        </p>
      </div>
    )
  }

  const sm = simplesMonth(data, ym, s)
  const noInvoice = withoutInvoice(data, ym)
  const limitPct = sm.ytd / SIMPLES_LIMIT_CENTS
  const tone = sm.overLimit || limitPct > 0.9 ? 'danger' : sm.overSublimit || limitPct > 0.75 ? 'warn' : 'ok'
  const payrollCats = data.categories.filter((c) => c.counts_payroll && !c.archived_at).length
  return (
    <div className="af-card fin-mei fin-tax">
      <div className="fin-card-head">
        <div>
          <h2>Simples Nacional · {monthName(m)}</h2>
          <p className="muted">
            {sm.annex === 'III' ? 'Anexo III' : 'Anexo V'}
            {s.simples_annex === 'fator_r' ? ' pelo Fator R' : ''}
            {sm.band ? ` · ${sm.band}ª faixa` : ''}
          </p>
        </div>
        {edit}
      </div>
      <dl className="fin-tax-grid">
        <div>
          <dt>DAS estimado do mês</dt>
          <dd>
            <strong>{sm.das == null ? '—' : brl(sm.das)}</strong>
            <small>
              sobre {brl(sm.revenue)} de receita · vence 20/{addMonths(ym, 1).slice(5, 7)}
            </small>
          </dd>
        </div>
        <div>
          <dt>Alíquota efetiva</dt>
          <dd>
            <strong>{sm.rate == null ? '—' : pct(sm.rate)}</strong>
            <small>
              {sm.rateSource === 'informada' ? 'informada pelo contador' : 'calculada pela tabela'}
            </small>
          </dd>
        </div>
        <div>
          <dt>Receita 12 meses (RBT12)</dt>
          <dd>
            <strong>{brl(sm.rbt12)}</strong>
            <small>
              {sm.proportional
                ? sm.monthsActive === 0
                  ? 'primeiro mês: receita do mês × 12'
                  : `${sm.monthsActive} ${sm.monthsActive === 1 ? 'mês' : 'meses'} de atividade, proporcional a 12`
                : '12 meses anteriores'}
            </small>
          </dd>
        </div>
        {s.simples_annex === 'fator_r' && (
          <div>
            <dt>Fator R (folha ÷ RBT12)</dt>
            <dd>
              <strong className={sm.fatorR != null && sm.fatorR >= FATOR_R_MIN ? 'is-ok' : ''}>
                {sm.fatorR == null ? '—' : pct(sm.fatorR, 1)}
              </strong>
              <small>
                {payrollCats === 0
                  ? 'marque as categorias de folha em Cadastros'
                  : sm.fatorR != null && sm.fatorR >= FATOR_R_MIN
                    ? 'a partir de 28%: Anexo III'
                    : 'abaixo de 28%: Anexo V'}
              </small>
            </dd>
          </div>
        )}
      </dl>
      <div className="fin-tax-limit">
        <span>
          Receita no ano {brl(sm.ytd)} <small>/ R$ 4,8 mi</small>
        </span>
        <div className="fin-fund-track">
          <i className={`is-${tone}`} style={{ width: `${Math.min(100, limitPct * 100)}%` }} />
        </div>
      </div>
      {(sm.overLimit || sm.overSublimit) && (
        <p className="form-alert form-alert--warn" role="status">
          {sm.overLimit
            ? 'A receita do ano passou do teto do Simples Nacional (R$ 4,8 milhões). Fale com o contador sobre o desenquadramento.'
            : `A receita do ano passou do sublimite de ${brlK(SIMPLES_SUBLIMIT_CENTS)}: o ISS passa a ser recolhido fora do DAS. Confirme com o contador.`}
        </p>
      )}
      {noInvoice.length > 0 && (
        <p className="form-alert form-alert--warn" role="status">
          {noInvoice.length} {noInvoice.length === 1 ? 'receita' : 'receitas'} de {monthName(m)} sem nota
          fiscal marcada como emitida ({brl(noInvoice.reduce((a, e) => a + e.amount_cents, 0))}). No Simples,
          toda venda de serviço tem NFS-e: marque “Nota fiscal: emitida” no lançamento.
        </p>
      )}
      <p className="muted fin-note">
        {ANNEX_LABEL[s.simples_annex]}. Estimativa para planejar o caixa pelas tabelas da LC 123/2006 (LC
        155/2016), com a receita lançada para cada mês; o valor oficial é o do PGDAS-D. O ISS já está dentro
        do DAS.
      </p>
    </div>
  )
}
