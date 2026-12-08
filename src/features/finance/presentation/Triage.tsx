import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  brl,
  dateBr,
  ymOf,
  type Approval,
  type ApprovalUndo,
  type FinAccount,
  type FinCategory,
  type LineStatus,
  type StatementLine,
  type Suggested,
} from '../domain/finance'
import { type AiSuggestion, type FeedbackStats } from '../domain/ai'
import { planLines, ruleCandidates, type LinePlan, type RuleCandidate, type Tier } from '../domain/learn'
import { type FinRule } from '../domain/rules'
import { useRun } from './use-run'
import { RulesPanel } from './RulesPanel'
import { confirmDelete } from './confirm'
import type { Ctx } from './shared'
import { useFinance } from './finance-context'

type Filter = 'pendente' | LineStatus | 'todas'
type Edit = { category?: string; title?: string; create?: boolean }
type Item = { line: StatementLine; plan: LinePlan }
type Props = { account: FinAccount; ym: string } & Pick<
  Ctx,
  'data' | 'canEdit' | 'notify' | 'reload' | 'goto'
>

const TIERS: { tier: Tier; title: string; text: string }[] = [
  {
    tier: 'pronta',
    title: 'Prontas para aprovar',
    text: 'Você já classificou assim antes, ou o lançamento já existe com o mesmo valor e a data próxima.',
  },
  {
    tier: 'revisar',
    title: 'Conferir',
    text: 'O sistema tem um palpite, mas vale uma olhada antes de aprovar.',
  },
  {
    tier: 'classificar',
    title: 'Classificar',
    text: 'Sem histórico parecido. Escolha a categoria: da próxima vez o sistema lembra.',
  },
]

const suggestedOf = (p: LinePlan): Suggested | undefined =>
  p.source === 'manual'
    ? undefined
    : {
        source: p.source,
        action: p.kind === 'match' ? 'casar' : p.kind === 'ignore' ? 'ignorar' : 'criar',
        categoryId: p.kind === 'ignore' ? null : p.categoryId,
      }

const DISMISS_KEY = 'fin-rule-dismissed'
function readDismissed(): Set<string> {
  try {
    return new Set(JSON.parse(localStorage.getItem(DISMISS_KEY) ?? '[]') as string[])
  } catch {
    return new Set()
  }
}

const kindOf = (l: StatementLine) => (l.amount_cents > 0 ? 'entrada' : 'saida')
const catLabel = (kind: 'entrada' | 'saida') => (kind === 'entrada' ? 'o segmento' : 'o tipo de custo')

export function Triage({ account, ym, data, canEdit, notify, reload, goto }: Props) {
  const fin = useFinance()
  const [filter, setFilter] = useState<Filter>('pendente')
  const [allMonths, setAllMonths] = useState(false)
  const [resolved, setResolved] = useState<Map<string, string | null>>(new Map())
  const [rejected, setRejected] = useState<Set<string>>(new Set())
  const [edits, setEdits] = useState<Record<string, Edit>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [bulkCat, setBulkCat] = useState('')
  const [bulkError, setBulkError] = useState('')
  const [undo, setUndo] = useState<{ count: number; token: ApprovalUndo } | null>(null)
  const [working, setWorking] = useState(false)
  const [aiAvail, setAiAvail] = useState<boolean | null>(null)
  const [ai, setAi] = useState<Map<string, AiSuggestion>>(new Map())
  const [aiTried, setAiTried] = useState<Set<string>>(new Set())
  const [aiBusy, setAiBusy] = useState(false)
  const [aiMsg, setAiMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null)
  const [rules, setRules] = useState<FinRule[]>([])
  const [showRules, setShowRules] = useState(false)
  const [dismissed, setDismissed] = useState<Set<string>>(() => readDismissed())
  const [stats, setStats] = useState<FeedbackStats | null>(null)
  const box = useRef<HTMLDivElement>(null)
  const undoTimer = useRef<ReturnType<typeof setTimeout>>(undefined)

  // Dados novos do servidor já refletem o que foi aprovado: solta só as linhas confirmadas,
  // mantendo escondidas as que ainda estão a caminho.
  const [seen, setSeen] = useState(data)
  if (seen !== data) {
    setSeen(data)
    if (resolved.size) {
      const stillPending = new Set(data.lines.filter((l) => l.status === 'pendente').map((l) => l.id))
      setResolved(new Map([...resolved].filter(([id]) => stillPending.has(id))))
    }
  }
  useEffect(() => () => clearTimeout(undoTimer.current), [])
  useEffect(() => {
    if (canEdit) void fin.financeAiAvailable().then(setAiAvail)
  }, [fin, canEdit])
  useEffect(() => {
    void fin
      .loadRules()
      .then(setRules)
      .catch(() => {})
  }, [fin, data])
  useEffect(() => {
    void fin
      .feedbackStats()
      .then(setStats)
      .catch(() => {})
  }, [fin, data])

  const accountLines = useMemo(
    () =>
      data.lines
        .filter((l) => l.account_id === account.id)
        .map((l) =>
          resolved.has(l.id)
            ? { ...l, status: 'conciliado' as const, entry_id: resolved.get(l.id) ?? null }
            : l,
        ),
    [data.lines, account.id, resolved],
  )
  const inMonth = (l: StatementLine) => allMonths || ymOf(l.posted_on) === ym
  const scoped = accountLines.filter(inMonth)
  const pending = scoped.filter((l) => l.status === 'pendente')
  const plans = useMemo(() => {
    const base = planLines(
      accountLines.filter((l) => l.status === 'pendente'),
      accountLines,
      data,
      rejected,
    )
    // A IA só entra onde o histórico não sabia (faixa "Classificar") e nunca passa de "Conferir".
    for (const [id, p] of base) {
      const a = p.tier === 'classificar' ? ai.get(id) : undefined
      if (a)
        base.set(id, {
          ...p,
          tier: 'revisar',
          kind: a.action === 'ignorar' ? 'ignore' : 'new',
          categoryId: a.categoryId,
          title: a.title || p.title,
          confidence: a.confidence,
          basis: `IA: ${a.reason || 'sugestão sem detalhe'}`,
          source: 'ia',
        })
    }
    return base
  }, [accountLines, data, rejected, ai])
  const items: Item[] = pending.flatMap((line) =>
    plans.get(line.id) ? [{ line, plan: plans.get(line.id)! }] : [],
  )
  const byTier = (t: Tier) => items.filter((i) => i.plan.tier === t)

  const resolvedCount = scoped.length - pending.length
  const hiddenOther = accountLines.length - scoped.length
  const showPending = filter === 'pendente' || filter === 'todas'
  const doneRows = scoped.filter((l) =>
    filter === 'todas' ? l.status !== 'pendente' : l.status === filter && filter !== 'pendente',
  )

  const cats = (kind: 'entrada' | 'saida') => data.categories.filter((c) => c.kind === kind && !c.archived_at)
  const edit = (id: string, patch: Edit) => {
    setEdits((p) => ({ ...p, [id]: { ...p[id], ...patch } }))
    setErrors((p) => (p[id] ? { ...p, [id]: '' } : p))
  }
  const effective = ({ line, plan }: Item) => {
    const e = edits[line.id]
    const mode: 'match' | 'ignore' | 'new' =
      plan.kind === 'match' ? 'match' : plan.kind === 'ignore' && !e?.create ? 'ignore' : 'new'
    return {
      mode,
      category: e?.category ?? (mode === 'new' && plan.kind === 'new' ? (plan.categoryId ?? '') : ''),
      title: e?.title ?? plan.title,
    }
  }
  const toApproval = (item: Item, force?: string): Approval | string => {
    const a = buildApproval(item, force)
    return typeof a === 'string' ? a : { ...a, suggested: suggestedOf(item.plan) }
  }
  const buildApproval = (item: Item, force?: string): Approval | string => {
    const v = force ? { ...effective(item), mode: 'new' as const, category: force } : effective(item)
    if (v.mode === 'match') return { line: item.line, kind: 'match', entry: item.plan.entry! }
    if (v.mode === 'ignore') return { line: item.line, kind: 'ignore' }
    if (!v.title.trim()) return 'Dê um nome ao lançamento.'
    if (!v.category)
      return cats(kindOf(item.line)).length
        ? `Escolha ${catLabel(kindOf(item.line))}.`
        : 'Cadastre uma categoria em Cadastros.'
    return { line: item.line, kind: 'create', categoryId: v.category, title: v.title }
  }

  const classifyNeeded = byTier('classificar').filter((i) => !aiTried.has(i.line.id))
  async function askAi() {
    const lines = classifyNeeded.map((i) => i.line)
    setAiBusy(true)
    setAiMsg(null)
    try {
      const got = await fin.classifyWithAi(lines, data)
      setAi((p) => new Map([...p, ...got]))
      setAiTried((p) => new Set([...p, ...lines.map((l) => l.id)]))
      const miss = lines.length - got.size
      setAiMsg({
        kind: 'ok',
        text: `A IA sugeriu ${got.size} de ${lines.length} linha${lines.length === 1 ? '' : 's'}. Confira antes de aprovar.${miss ? ` ${miss} ficaram sem sugestão: classifique à mão.` : ''}`,
      })
    } catch (e) {
      setAiMsg({ kind: 'error', text: e instanceof Error ? e.message : 'Não foi possível consultar a IA.' })
    } finally {
      setAiBusy(false)
    }
  }

  function pushUndo(count: number, token: ApprovalUndo) {
    setUndo((u) => ({
      count: (u?.count ?? 0) + count,
      token: u
        ? {
            lineIds: [...u.token.lineIds, ...token.lineIds],
            created: [...u.token.created, ...token.created],
            matched: [...u.token.matched, ...token.matched],
          }
        : token,
    }))
    clearTimeout(undoTimer.current)
    undoTimer.current = setTimeout(() => setUndo(null), 15_000)
  }

  const candidates = canEdit
    ? ruleCandidates(data, rules)
        .filter((c) => !dismissed.has(`${c.dir}:${c.counterparty}`))
        .slice(0, 3)
    : []
  async function promote(c: RuleCandidate) {
    try {
      await fin.createRule(c)
      const applied = await fin.applyAutoRules(account.id)
      if (applied.undo) pushUndo(applied.count, applied.undo)
      notify(
        'ok',
        `Regra criada. ${applied.count ? `${applied.count} linha${applied.count === 1 ? '' : 's'} pendente${applied.count === 1 ? '' : 's'} aprovada${applied.count === 1 ? '' : 's'} agora; as` : 'As'} próximas importações dessa contraparte entram já aprovadas.`,
      )
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível criar a regra.')
    }
    reload()
  }
  function dismiss(c: RuleCandidate) {
    const next = new Set(dismissed).add(`${c.dir}:${c.counterparty}`)
    setDismissed(next)
    try {
      localStorage.setItem(DISMISS_KEY, JSON.stringify([...next]))
    } catch {
      /* sem armazenamento: some só até recarregar */
    }
  }

  async function commit(list: Approval[]) {
    if (!list.length) return
    setResolved((p) => {
      const n = new Map(p)
      for (const a of list) n.set(a.line.id, a.kind === 'match' ? a.entry.id : null)
      return n
    })
    setSelected((p) => new Set([...p].filter((id) => !list.some((a) => a.line.id === id))))
    try {
      pushUndo(list.length, await fin.approveLines(list))
    } catch (e) {
      setResolved((p) => new Map([...p].filter(([id]) => !list.some((a) => a.line.id === id))))
      notify('error', e instanceof Error ? e.message : 'Não foi possível aprovar.')
    }
    reload()
  }

  function approve(item: Item) {
    const a = toApproval(item)
    if (typeof a === 'string') return setErrors((p) => ({ ...p, [item.line.id]: a }))
    void commit([a])
  }

  async function approveMany(list: Item[], force?: string) {
    const ok: Approval[] = []
    const bad: Record<string, string> = {}
    for (const i of list) {
      const a = toApproval(i, force)
      if (typeof a === 'string') bad[i.line.id] = a
      else ok.push(a)
    }
    if (Object.keys(bad).length) setErrors((p) => ({ ...p, ...bad }))
    setWorking(true)
    await commit(ok)
    setWorking(false)
    if (Object.keys(bad).length)
      notify('error', `${Object.keys(bad).length} linha(s) ficaram de fora: veja o aviso em cada uma.`)
  }

  async function revert() {
    if (!undo) return
    const t = undo.token
    setUndo(null)
    clearTimeout(undoTimer.current)
    setResolved((p) => new Map([...p].filter(([id]) => !t.lineIds.includes(id))))
    try {
      await fin.undoApproval(t)
      notify('ok', 'Aprovação desfeita.')
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível desfazer.')
    }
    reload()
  }

  const selItems = items.filter((i) => selected.has(i.line.id))
  const selKinds = new Set(selItems.map((i) => kindOf(i.line)))
  const selKind = selKinds.size === 1 ? [...selKinds][0] : null
  function bulkApprove() {
    if (!selKind) return setBulkError('Escolha só entradas ou só saídas para aplicar uma categoria.')
    if (!bulkCat)
      return setBulkError(`Escolha ${catLabel(selKind)} para aplicar às ${selItems.length} linhas.`)
    setBulkError('')
    void approveMany(selItems, bulkCat)
  }

  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    const t = e.target as HTMLElement
    const row = t.closest<HTMLElement>('[data-row]')
    if (t.matches('input:not([type=checkbox]),select,textarea')) {
      if (e.key === 'Escape') row?.focus()
      return
    }
    if (!row || e.metaKey || e.ctrlKey || e.altKey) return
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('[data-row]')]
    const i = rows.indexOf(row)
    const move = (to?: HTMLElement) => {
      e.preventDefault()
      to?.focus()
    }
    if (e.key === 'j' || e.key === 'ArrowDown') move(rows[i + 1])
    else if (e.key === 'k' || e.key === 'ArrowUp') move(rows[i - 1])
    else if (e.key === 'c') move(row.querySelector<HTMLElement>('select') ?? undefined)
    else if (e.key === 'x') {
      e.preventDefault()
      row.querySelector<HTMLElement>('input[type=checkbox]')?.click()
    } else if ((e.key === 'Enter' && t === row) || e.key === 'i') {
      e.preventDefault()
      const next = rows[i + 1]?.dataset.line ?? rows[i - 1]?.dataset.line
      row.querySelector<HTMLElement>(e.key === 'i' ? '[data-act=ignore]' : '[data-act=approve]')?.click()
      if (next)
        setTimeout(() => box.current?.querySelector<HTMLElement>(`[data-line="${next}"]`)?.focus(), 50)
    }
  }

  const pct = scoped.length ? Math.round((resolvedCount / scoped.length) * 100) : 0
  async function removeLines(ids: string[], what: string) {
    if (!confirmDelete(what)) return
    try {
      await fin.deleteStatementLines(ids)
      setSelected(new Set())
      await reload()
      notify('ok', ids.length === 1 ? 'Transação apagada.' : `${ids.length} transações apagadas.`)
    } catch (e) {
      notify('error', e instanceof Error ? e.message : 'Não foi possível apagar.')
    }
  }

  const rowProps = (item: Item) => ({
    item,
    canEdit,
    value: effective(item),
    cats: cats(kindOf(item.line)),
    error: errors[item.line.id],
    checked: selected.has(item.line.id),
    onCheck: (v: boolean) =>
      setSelected((p) => {
        const n = new Set(p)
        if (v) n.add(item.line.id)
        else n.delete(item.line.id)
        return n
      }),
    onEdit: (p: Edit) => edit(item.line.id, p),
    onApprove: () => approve(item),
    onIgnore: () => void commit([{ line: item.line, kind: 'ignore', suggested: suggestedOf(item.plan) }]),
    onReject: () => setRejected((p) => new Set(p).add(item.line.id)),
    onDelete: () => void removeLines([item.line.id], 'esta transação do extrato'),
    goto,
  })

  return (
    <div className="fin-recon">
      <div className="fin-recon-head">
        <div>
          <h2>Conciliação · {account.name}</h2>
          <p className="muted">
            {resolvedCount} de {scoped.length} resolvida{scoped.length === 1 ? '' : 's'}{' '}
            {allMonths ? 'no total' : 'no mês'} · {byTier('pronta').length} pronta
            {byTier('pronta').length === 1 ? '' : 's'} · {byTier('revisar').length} para conferir ·{' '}
            {byTier('classificar').length} para classificar
          </p>
          {stats && (stats.regra.total >= 5 || stats.ia.total >= 5) && (
            <p className="af-hint fin-stats">
              Sugestões aceitas sem edição (30 dias):{' '}
              {(
                [
                  ['regra', 'histórico'],
                  ['ia', 'IA'],
                ] as const
              )
                .filter(([k]) => stats[k].total >= 5)
                .map(
                  ([k, label]) =>
                    `${label} ${Math.round((stats[k].accepted / stats[k].total) * 100)}% (${stats[k].total})`,
                )
                .join(' · ')}
            </p>
          )}
          <div
            className="fin-prog"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Linhas resolvidas"
          >
            <i style={{ width: `${pct}%` }} />
          </div>
        </div>
        <div className="fin-recon-actions">
          <label className="fin-check">
            <input type="checkbox" checked={allMonths} onChange={(e) => setAllMonths(e.target.checked)} />
            Todos os meses
          </label>
          {canEdit && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={() => setShowRules((v) => !v)}
              aria-expanded={showRules}
            >
              Regras automáticas ({rules.filter((r) => r.active).length})
            </button>
          )}
          <select value={filter} onChange={(e) => setFilter(e.target.value as Filter)} aria-label="Filtrar">
            <option value="pendente">Pendentes</option>
            <option value="conciliado">Conciliadas</option>
            <option value="ignorado">Ignoradas</option>
            <option value="todas">Todas</option>
          </select>
        </div>
      </div>
      {showRules && (
        <RulesPanel
          rules={rules}
          categories={data.categories}
          notify={notify}
          onChange={() => {
            void fin
              .loadRules()
              .then(setRules)
              .catch(() => {})
            reload()
          }}
        />
      )}
      {candidates.map((c) => (
        <div key={`${c.dir}:${c.counterparty}`} className="fin-rule-offer" role="note">
          <p>
            Você {c.action === 'ignorar' ? 'ignorou' : 'aprovou'} <b>{c.title || c.counterparty}</b> {c.times}{' '}
            vezes
            {c.action === 'criar' && (
              <>
                {' '}
                como <b>{data.categories.find((x) => x.id === c.categoryId)?.name ?? 'a mesma categoria'}</b>
              </>
            )}{' '}
            ({c.minCents === c.maxCents ? brl(c.minCents) : `${brl(c.minCents)} a ${brl(c.maxCents)}`}).
            Aprovar sozinho nas próximas importações, desde que o valor esteja nessa faixa?
          </p>
          <span className="fin-rule-offer-act">
            <button type="button" className="btn btn-primary btn-sm" onClick={() => void promote(c)}>
              Sim, aprovar sozinho
            </button>
            <button type="button" className="link-button" onClick={() => dismiss(c)}>
              Agora não
            </button>
          </span>
        </div>
      ))}
      {aiMsg && (
        <p
          className={`form-alert form-alert--${aiMsg.kind === 'ok' ? 'ok' : 'error'} fin-ai-msg`}
          role="status"
        >
          {aiMsg.text}
        </p>
      )}
      {hiddenOther > 0 && !allMonths && (
        <p className="af-hint">
          Há {hiddenOther} transações de outros meses. Marque “Todos os meses” para vê-las.
        </p>
      )}
      {canEdit && showPending && items.length > 0 && (
        <p className="af-hint fin-keys">
          Atalhos: <kbd>J</kbd>/<kbd>K</kbd> navegar · <kbd>Enter</kbd> aprovar · <kbd>C</kbd> categoria ·{' '}
          <kbd>I</kbd> ignorar · <kbd>X</kbd> selecionar
        </p>
      )}

      <div ref={box} onKeyDown={onKey}>
        {showPending && items.length === 0 && filter === 'pendente' && (
          <p className="muted fin-empty-line">Nada pendente nesta seleção. Tudo conciliado.</p>
        )}
        {showPending &&
          TIERS.map(({ tier, title, text }) => {
            const list = byTier(tier)
            if (!list.length) return null
            const groups = groupItems(list)
            return (
              <section key={tier} className={`fin-tier fin-tier--${tier}`}>
                <header className="fin-tier-head">
                  <div>
                    <h3>
                      {title} <span>{list.length}</span>
                    </h3>
                    <p>{text}</p>
                  </div>
                  {canEdit && tier === 'classificar' && (
                    <div className="fin-ai">
                      {aiAvail && classifyNeeded.length > 0 && (
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          disabled={aiBusy}
                          onClick={() => void askAi()}
                          title="Usa a IA só nestas linhas, sem histórico. Nada é aprovado sozinho."
                        >
                          {aiBusy ? 'Consultando a IA…' : `Sugerir com IA (${classifyNeeded.length})`}
                        </button>
                      )}
                      {aiAvail === false && (
                        <small>IA não configurada (Administração → Central de IA).</small>
                      )}
                    </div>
                  )}
                  {canEdit && tier === 'pronta' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      disabled={working}
                      onClick={() => void approveMany(list)}
                    >
                      {working ? 'Aprovando…' : `Aprovar as ${list.length} prontas`}
                    </button>
                  )}
                </header>
                {groups.map((g) =>
                  g.items.length > 1 && g.items.every((i) => i.plan.kind !== 'match') ? (
                    <GroupBlock
                      key={g.key}
                      items={g.items}
                      cats={cats(kindOf(g.items[0]!.line))}
                      canEdit={canEdit}
                      effective={effective}
                      selected={selected}
                      setSelected={setSelected}
                      approveMany={approveMany}
                      working={working}
                      goto={goto}
                    >
                      {g.items.map((i) => (
                        <PendingRow key={i.line.id} {...rowProps(i)} />
                      ))}
                    </GroupBlock>
                  ) : (
                    g.items.map((i) => <PendingRow key={i.line.id} {...rowProps(i)} />)
                  ),
                )}
              </section>
            )
          })}
        {doneRows.length > 0 && (
          <div className="fin-recon-list">
            {doneRows.map((l) => (
              <DoneRow key={l.id} line={l} data={data} canEdit={canEdit} notify={notify} reload={reload} />
            ))}
          </div>
        )}
        {!showPending && doneRows.length === 0 && (
          <p className="muted fin-empty-line">Nenhuma transação nesta seleção.</p>
        )}
      </div>

      {canEdit && selItems.length > 0 && (
        <div className="fin-bulk" role="region" aria-label="Seleção">
          <b>
            {selItems.length} selecionada{selItems.length === 1 ? '' : 's'}
          </b>
          <select
            value={bulkCat}
            onChange={(e) => {
              setBulkCat(e.target.value)
              setBulkError('')
            }}
            aria-label="Categoria para aplicar"
            disabled={!selKind}
          >
            <option value="">
              {selKind ? `Escolha ${catLabel(selKind)}…` : 'Misture só entradas ou só saídas'}
            </option>
            {selKind &&
              cats(selKind).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
          </select>
          <button type="button" className="btn btn-primary btn-sm" onClick={bulkApprove} disabled={working}>
            Aprovar com esta categoria
          </button>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() =>
              void commit(
                selItems.map((i) => ({
                  line: i.line,
                  kind: 'ignore' as const,
                  suggested: suggestedOf(i.plan),
                })),
              )
            }
          >
            Ignorar
          </button>
          <button
            type="button"
            className="link-button danger"
            onClick={() =>
              void removeLines(
                selItems.map((i) => i.line.id),
                `${selItems.length} transaç${selItems.length === 1 ? 'ão' : 'ões'} do extrato`,
              )
            }
          >
            Apagar
          </button>
          <button type="button" className="link-button" onClick={() => setSelected(new Set())}>
            Limpar
          </button>
          {bulkError && (
            <span className="fin-bulk-err" role="alert">
              {bulkError}
            </span>
          )}
        </div>
      )}
      {undo && (
        <div className="fin-undo" role="status">
          <span>
            {undo.count} linha{undo.count === 1 ? '' : 's'} aprovada{undo.count === 1 ? '' : 's'}.
          </span>
          <button type="button" className="link-button" onClick={revert}>
            Desfazer
          </button>
        </div>
      )}
    </div>
  )
}

function groupItems(list: Item[]) {
  const map = new Map<string, Item[]>()
  for (const i of list) {
    const k = i.plan.group || `__${i.line.id}`
    map.set(k, [...(map.get(k) ?? []), i])
  }
  return [...map.entries()].map(([key, items]) => ({ key, items }))
}

type Eff = (i: Item) => { mode: 'match' | 'ignore' | 'new'; category: string; title: string }

function GroupBlock({
  items,
  cats,
  canEdit,
  effective,
  selected,
  setSelected,
  approveMany,
  working,
  goto,
  children,
}: {
  items: Item[]
  cats: FinCategory[]
  canEdit: boolean
  effective: Eff
  selected: Set<string>
  setSelected: (v: Set<string>) => void
  approveMany: (l: Item[], force?: string) => Promise<void>
  working: boolean
  goto: Ctx['goto']
  children: React.ReactNode
}) {
  const common = useMemo(() => {
    const n = new Map<string, number>()
    for (const i of items) {
      const c = effective(i).category
      if (c) n.set(c, (n.get(c) ?? 0) + 1)
    }
    return [...n.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? ''
  }, [items]) // eslint-disable-line react-hooks/exhaustive-deps
  const [cat, setCat] = useState(common)
  const [err, setErr] = useState('')
  const kind = kindOf(items[0]!.line)
  const total = items.reduce((s, i) => s + i.line.amount_cents, 0)
  const all = items.every((i) => selected.has(i.line.id))
  const name = items[0]!.plan.title
  function apply() {
    if (!cat)
      return setErr(
        cats.length
          ? `Escolha ${catLabel(kind)} para as ${items.length} linhas.`
          : 'Cadastre uma categoria em Cadastros.',
      )
    setErr('')
    void approveMany(items, cat)
  }
  return (
    <div className="fin-group">
      <div className="fin-group-head">
        {canEdit && (
          <input
            type="checkbox"
            checked={all}
            aria-label={`Selecionar as ${items.length} linhas de ${name}`}
            onChange={(e) => {
              const n = new Set(selected)
              for (const i of items) n[e.target.checked ? 'add' : 'delete'](i.line.id)
              setSelected(n)
            }}
          />
        )}
        <div className="fin-group-name">
          <b>{name}</b>
          <small>
            {items.length} linhas · {brl(total)}
          </small>
        </div>
        {canEdit && (
          <div className="fin-group-act">
            <select
              value={cat}
              onChange={(e) => {
                setCat(e.target.value)
                setErr('')
              }}
              aria-label={`Categoria para as linhas de ${name}`}
              aria-invalid={!!err}
            >
              <option value="">Escolha {catLabel(kind)}…</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="button" className="btn btn-ghost btn-sm" disabled={working} onClick={apply}>
              Aprovar as {items.length}
            </button>
            {!cats.length && (
              <button type="button" className="link-button" onClick={() => goto('cadastros')}>
                Ir para Cadastros
              </button>
            )}
          </div>
        )}
        {err && (
          <p className="field-error fin-group-err" role="alert">
            {err}
          </p>
        )}
      </div>
      {children}
    </div>
  )
}

function PendingRow({
  item,
  canEdit,
  value,
  cats,
  error,
  checked,
  onCheck,
  onEdit,
  onApprove,
  onIgnore,
  onReject,
  onDelete,
  goto,
}: {
  item: Item
  canEdit: boolean
  value: { mode: 'match' | 'ignore' | 'new'; category: string; title: string }
  cats: FinCategory[]
  error?: string
  checked: boolean
  onCheck: (v: boolean) => void
  onEdit: (p: Edit) => void
  onApprove: () => void
  onIgnore: () => void
  onReject: () => void
  onDelete: () => void
  goto: Ctx['goto']
}) {
  const { line, plan } = item
  const kind = kindOf(line)
  return (
    <div
      className={`fin-recon-row fin-tri-row ${error ? 'has-error' : ''}`}
      data-row
      data-line={line.id}
      tabIndex={0}
    >
      <span className="fin-tri-check">
        {canEdit && value.mode !== 'match' && (
          <input
            type="checkbox"
            checked={checked}
            onChange={(e) => onCheck(e.target.checked)}
            aria-label="Selecionar linha"
          />
        )}
      </span>
      <span className="fin-recon-date">{dateBr(line.posted_on).slice(0, 5)}</span>
      <span className="fin-recon-bank">{line.description}</span>
      <span className={`fin-amount ${line.amount_cents > 0 ? 'is-ok' : ''}`}>{brl(line.amount_cents)}</span>
      <span className="fin-recon-match">
        {value.mode === 'match' ? (
          <>
            <b>{plan.entry!.description}</b>
            <small>{plan.basis}</small>
          </>
        ) : value.mode === 'ignore' ? (
          <>
            <b>Não vira lançamento</b>
            <small>{plan.basis}</small>
          </>
        ) : canEdit ? (
          <>
            <input
              className="fin-tri-title"
              value={value.title}
              onChange={(e) => onEdit({ title: e.target.value })}
              aria-label="Nome do lançamento"
            />
            <select
              className="fin-tri-cat"
              value={value.category}
              onChange={(e) => onEdit({ category: e.target.value })}
              aria-label={kind === 'entrada' ? 'Segmento' : 'Tipo de custo'}
              aria-invalid={!!error}
            >
              <option value="">Escolha {catLabel(kind)}…</option>
              {cats.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <small>{plan.basis}</small>
          </>
        ) : (
          <small>{plan.basis}</small>
        )}
        {error && (
          <span className="field-error" role="alert">
            {error}{' '}
            {!cats.length && value.mode === 'new' && (
              <button type="button" className="link-button" onClick={() => goto('cadastros')}>
                Ir para Cadastros
              </button>
            )}
          </span>
        )}
      </span>
      <span className="fin-recon-act">
        {canEdit && (
          <>
            <button
              type="button"
              className={
                value.mode === 'new' && !value.category ? 'btn btn-ghost btn-sm' : 'btn btn-primary btn-sm'
              }
              data-act="approve"
              onClick={onApprove}
            >
              {value.mode === 'ignore' ? 'Ignorar' : value.mode === 'match' ? 'Confirmar' : 'Aprovar'}
            </button>
            {value.mode === 'match' && (
              <button
                type="button"
                className="link-button"
                onClick={onReject}
                title="Criar um lançamento novo a partir desta linha"
              >
                Não é esse
              </button>
            )}
            {value.mode === 'ignore' && (
              <button
                type="button"
                className="link-button"
                onClick={() => onEdit({ create: true, category: '' })}
              >
                Criar lançamento
              </button>
            )}
            {value.mode !== 'ignore' && (
              <button
                type="button"
                className="link-button"
                data-act="ignore"
                onClick={onIgnore}
                title="Ex.: transferência entre contas suas"
              >
                Ignorar
              </button>
            )}
            <button
              type="button"
              className="link-button danger"
              onClick={onDelete}
              title="Dados enviados por engano ou errados"
            >
              Apagar
            </button>
          </>
        )}
      </span>
    </div>
  )
}

function DoneRow({
  line,
  data,
  canEdit,
  notify,
  reload,
}: { line: StatementLine; data: Ctx['data']; canEdit: boolean } & Pick<Ctx, 'notify' | 'reload'>) {
  const fin = useFinance()
  const { busy, run } = useRun(notify, reload)
  const linked = line.entry_id ? data.entries.find((e) => e.id === line.entry_id) : undefined
  const catName = data.categories.find((c) => c.id === linked?.category_id)?.name
  return (
    <div className={`fin-recon-row ${line.status === 'conciliado' ? 'is-done' : 'is-ignored'}`}>
      <span className="fin-recon-date">{dateBr(line.posted_on).slice(0, 5)}</span>
      <span className="fin-recon-bank">{line.description}</span>
      <span className={`fin-amount ${line.amount_cents > 0 ? 'is-ok' : ''}`}>{brl(line.amount_cents)}</span>
      <span className="fin-recon-match">
        {line.status === 'conciliado' ? (
          <>
            <b>{linked?.description ?? 'Lançamento'}</b>
            <small>{catName ?? 'Sem categoria'}</small>
          </>
        ) : (
          <small>Ignorada (não vira lançamento)</small>
        )}
      </span>
      <span className="fin-recon-act">
        {line.status === 'conciliado' && <span className="fin-done">✓ Conciliado</span>}
        {canEdit && (
          <button
            type="button"
            className="link-button"
            disabled={busy}
            onClick={() =>
              run(
                () => fin.setLineStatus(line.id, 'pendente'),
                line.status === 'conciliado' ? 'Conciliação desfeita.' : undefined,
              )
            }
          >
            {line.status === 'conciliado' ? 'Desfazer' : 'Reabrir'}
          </button>
        )}
        {canEdit && (
          <button
            type="button"
            className="link-button danger"
            disabled={busy}
            title={
              line.status === 'conciliado'
                ? 'O lançamento já criado continua; só a linha do extrato some'
                : 'Dados enviados por engano ou errados'
            }
            onClick={() =>
              confirmDelete('esta transação do extrato') &&
              run(() => fin.deleteStatementLines([line.id]), 'Transação apagada.')
            }
          >
            Apagar
          </button>
        )}
      </span>
    </div>
  )
}
