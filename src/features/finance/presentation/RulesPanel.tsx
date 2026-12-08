import { brl, type FinCategory } from '../domain/finance'
import { type FinRule } from '../domain/rules'
import { confirmDelete } from './confirm'
import type { Notify } from './shared'
import { useFinance } from './finance-context'

export function RulesPanel({
  rules,
  categories,
  notify,
  onChange,
}: {
  rules: FinRule[]
  categories: FinCategory[]
  notify: Notify
  onChange: () => void
}) {
  const fin = useFinance()
  async function act(fn: () => Promise<void>) {
    try {
      await fn()
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível salvar.')
    }
    onChange()
  }
  if (!rules.length)
    return (
      <p className="af-note fin-rules-empty">
        Nenhuma regra ainda. Quando você classificar a mesma contraparte do mesmo jeito 5 vezes, o sistema
        oferece a regra aqui.
      </p>
    )
  return (
    <div className="fin-rules" role="region" aria-label="Regras automáticas">
      {rules.map((r) => (
        <div key={r.id} className={`fin-rule ${r.active ? '' : 'is-off'}`}>
          <span className="fin-rule-name">
            <b>{r.title || r.counterparty}</b>
            <small>
              {r.dir === 'e' ? 'Entrada' : 'Saída'} ·{' '}
              {r.action === 'ignorar'
                ? 'ignorar'
                : (categories.find((c) => c.id === r.category_id)?.name ?? 'categoria removida')}{' '}
              · {brl(r.min_cents)}
              {r.max_cents !== r.min_cents && ` a ${brl(r.max_cents)}`}
            </small>
          </span>
          <label className="fin-check">
            <input
              type="checkbox"
              checked={r.active}
              onChange={(e) => void act(() => fin.setRuleActive(r.id, e.target.checked))}
            />
            Aprovar sozinho
          </label>
          <button
            type="button"
            className="link-button fin-danger-btn"
            onClick={() => confirmDelete('esta regra') && void act(() => fin.deleteRule(r.id))}
          >
            Excluir
          </button>
        </div>
      ))}
    </div>
  )
}
