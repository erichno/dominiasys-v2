// Regras de aprovação automática: uma contraparte que o usuário sempre classifica do mesmo jeito
// vira regra, e as próximas linhas dela (com valor na faixa já vista) entram já aprovadas.
import type { Approval, StatementLine } from './finance'
import { counterpartyKeys } from './learn'

export type FinRule = {
  id: string
  dir: 'e' | 's'
  counterparty: string
  action: 'criar' | 'ignorar'
  category_id: string | null
  title: string
  min_cents: number
  max_cents: number
  active: boolean
  created_at: string
}

/** Dentro da faixa já vista (com 20% de folga); fora dela a linha segue para revisão. */
export const ruleCovers = (r: Pick<FinRule, 'min_cents' | 'max_cents'>, cents: number) => {
  const v = Math.abs(cents)
  return v >= r.min_cents * 0.8 && v <= r.max_cents * 1.2
}

/** Das linhas pendentes, as que uma regra ativa aprova sozinha (criar com a categoria da regra ou ignorar). */
export function autoApprovals(
  rules: FinRule[],
  lines: StatementLine[],
  kindById: Map<string, string>,
): Approval[] {
  const active = rules.filter((r) => r.active)
  const list: Approval[] = []
  for (const line of lines) {
    if (line.status !== 'pendente') continue
    const dir = line.amount_cents > 0 ? 'e' : 's'
    const k2 = counterpartyKeys(line.description).k2
    const rule = active.find((r) => r.dir === dir && r.counterparty === k2)
    if (!rule || !ruleCovers(rule, line.amount_cents)) continue
    const suggested = { source: 'regra' as const, action: rule.action, categoryId: rule.category_id }
    if (rule.action === 'ignorar') list.push({ line, kind: 'ignore', suggested })
    else if (rule.category_id && kindById.get(rule.category_id) === (dir === 'e' ? 'entrada' : 'saida'))
      list.push({
        line,
        kind: 'create',
        categoryId: rule.category_id,
        title: rule.title || line.description,
        note: 'Aprovado automaticamente por uma regra de conciliação.',
        suggested,
      })
  }
  return list
}
