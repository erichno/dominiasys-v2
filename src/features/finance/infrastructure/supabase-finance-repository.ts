// Adaptador Supabase de Finanças: leituras e escritas nas tabelas fin_* (RLS decide quem vê e quem edita).
// Trazido das funções de banco do módulo de referência, agora atrás da porta FinanceRepository.
import type { FeedbackStats } from '../domain/ai'
import type { FinGroup } from '../domain/annual'
import type { CostAccount, CostNature } from '../domain/costs'
import {
  daysInMonth,
  ymOf,
  type AccountInput,
  type Approval,
  type ApprovalUndo,
  type DuePayment,
  type EntryInput,
  type EntryKind,
  type EntryStatus,
  type FinAccount,
  type FinCategory,
  type FinData,
  type FinEntry,
  type FinFund,
  type FinFundMove,
  type FinSettings,
  type FundInput,
  type ImportBatch,
  type MixItem,
  type MixPlan,
  type OpexItem,
  type PaidPayment,
  type ParsedLine,
  type StatementImport,
  type StatementLine,
} from '../domain/finance'
import type { RuleCandidate } from '../domain/learn'
import type { FinRule } from '../domain/rules'
import type {
  CategoryInput,
  CostAccountInput,
  FinanceRepository,
  FundMoveInput,
  NewCategoryRow,
  NewEntryRow,
} from '../application/ports'
import type { SupabaseClient } from '@supabase/supabase-js'

type DbError = { code?: string; message: string }

/** Erro do banco → mensagem de tela (as regras do banco já vêm em português). */
function fail(error: DbError, what = 'salvar'): never {
  if (error.code === '23505') throw new Error('Já existe um registro com esse nome ou essa origem.')
  if (error.code === '23503')
    throw new Error('Este item está em uso (lançamentos ou extratos). Arquive em vez de apagar.')
  if (error.code === '42501') throw new Error(`Sem permissão para ${what} em Finanças.`)
  throw new Error(error.message)
}

/** Evita tratar o limite padrão do PostgREST como o total de registros. */
async function readAllRows<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = []
  const size = 500
  for (let from = 0; ; from += size) {
    const result = await page(from, from + size - 1)
    if (result.error) throw new Error(result.error.message)
    rows.push(...(result.data ?? []))
    if ((result.data?.length ?? 0) < size) return rows
  }
}

const inChunks = async <T>(
  list: T[],
  size: number,
  fn: (x: T) => PromiseLike<{ error: { message: string } | null }>,
) => {
  for (let i = 0; i < list.length; i += size) {
    const res = await Promise.all(list.slice(i, i + size).map(fn))
    const bad = res.find((r) => r.error)
    if (bad?.error) throw new Error(bad.error.message)
  }
}

export class SupabaseFinanceRepository implements FinanceRepository {
  private readonly db: SupabaseClient

  constructor(client: SupabaseClient) {
    this.db = client
  }

  private async me() {
    const { data } = await this.db.auth.getUser()
    return data.user?.id ?? null
  }

  async load(): Promise<FinData> {
    const c = this.db
    const [
      accounts,
      categories,
      entries,
      funds,
      moves,
      settings,
      opex,
      mixItems,
      mixPlan,
      lines,
      imports,
      batches,
      costAccounts,
    ] = await Promise.all([
      c.from('fin_accounts').select('*').order('position').order('name'),
      c.from('fin_categories').select('*').order('position').order('name'),
      readAllRows<FinEntry>((from, to) =>
        c.from('fin_entries').select('*').order('entry_date').order('created_at').range(from, to),
      ),
      c.from('fin_funds').select('*').order('position').order('name'),
      readAllRows<FinFundMove>((from, to) =>
        c.from('fin_fund_moves').select('*').order('move_date', { ascending: false }).range(from, to),
      ),
      c
        .from('fin_settings')
        .select(
          'revenue_goal_cents, break_even_cents, mei_limit_cents, show_projection, tax_regime, simples_annex, activity_start, simples_rate_bps',
        )
        .eq('id', true)
        .single(),
      c.from('fin_opex_items').select('*').order('position').order('label'),
      c.from('fin_mix_items').select('*').order('position').order('name'),
      c.from('fin_mix_plan').select('*'),
      readAllRows<StatementLine>((from, to) =>
        c.from('fin_statement_lines').select('*').order('posted_on').range(from, to),
      ),
      c.from('fin_statement_imports').select('*').order('created_at', { ascending: false }).limit(50),
      c.from('fin_import_batches').select('*').order('created_at', { ascending: false }).limit(50),
      c.from('fin_cost_accounts').select('id, key, name, nature, fixed_bps').order('name'),
    ])
    for (const r of [
      accounts,
      categories,
      funds,
      settings,
      opex,
      mixItems,
      mixPlan,
      imports,
      batches,
      costAccounts,
    ])
      if (r.error) throw new Error(r.error.message)
    return {
      accounts: accounts.data as FinAccount[],
      categories: categories.data as FinCategory[],
      entries,
      funds: funds.data as FinFund[],
      moves,
      settings: settings.data as FinSettings,
      opex: opex.data as OpexItem[],
      mixItems: mixItems.data as MixItem[],
      mixPlan: mixPlan.data as MixPlan[],
      lines,
      imports: imports.data as StatementImport[],
      batches: batches.data as ImportBatch[],
      costAccounts: costAccounts.data as CostAccount[],
    }
  }

  // ---------------------------------------------------------------- cálculos

  async saveEntry(input: EntryInput) {
    const { id, ...row } = input
    const clean = { ...row, description: row.description.trim(), notes: row.notes?.trim() || null }
    if (id) {
      const { error } = await this.db.from('fin_entries').update(clean).eq('id', id)
      if (error) fail(error)
    } else {
      const { error } = await this.db.from('fin_entries').insert({ ...clean, created_by: await this.me() })
      if (error) fail(error)
    }
  }
  async createEntries(list: EntryInput[]) {
    const by = await this.me()
    // Sem a chave "id": num insert em lote, chave ausente vira null em vez de usar o padrão do banco.
    const rows = list.map(({ id: _id, ...e }) => ({
      ...e,
      description: e.description.trim(),
      notes: e.notes?.trim() || null,
      created_by: by,
    }))
    const { error } = await this.db.from('fin_entries').insert(rows)
    if (error) fail(error)
  }
  async deleteEntry(id: string) {
    const { error } = await this.db.from('fin_entries').delete().eq('id', id)
    if (error) fail(error, 'apagar')
  }
  /** Pagamentos por fazer (saídas em conta, em aberto ou programadas) do mês atual e os vencidos de meses anteriores. */
  async loadDuePayments(today: string): Promise<DuePayment[]> {
    const ym = ymOf(today)
    const end = `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`
    const [entries, accounts, categories] = await Promise.all([
      this.db
        .from('fin_entries')
        .select('id, description, amount_cents, entry_date, status, category_id, account_id')
        .eq('kind', 'saida')
        .in('status', ['em_aberto', 'programado'])
        .lte('entry_date', end)
        .order('entry_date')
        .limit(500),
      this.db.from('fin_accounts').select('id, name, kind, opening_date'),
      this.db.from('fin_categories').select('id, name'),
    ])
    for (const r of [entries, accounts, categories]) if (r.error) throw new Error(r.error.message)
    const acc = new Map(
      (accounts.data ?? []).map((a) => [
        a.id as string,
        a as { name: string; kind: string; opening_date: string | null },
      ]),
    )
    const cat = new Map((categories.data ?? []).map((c) => [c.id as string, c.name as string]))
    return (entries.data ?? [])
      .filter((e) => {
        const a = acc.get(e.account_id as string)
        return a?.kind === 'conta' && (!a.opening_date || (e.entry_date as string) >= a.opening_date)
      })
      .map(
        (e) =>
          ({
            id: e.id,
            description: e.description,
            amount_cents: e.amount_cents,
            entry_date: e.entry_date,
            status: e.status,
            category: cat.get(e.category_id as string) ?? null,
            account: acc.get(e.account_id as string)!.name,
          }) as DuePayment,
      )
  }

  /** Pagamentos do estúdio já feitos no mês (saídas pagas em conta corrente; item de cartão e gasto pessoal ficam de fora). */
  async loadMonthPaid(today: string): Promise<PaidPayment[]> {
    const ym = ymOf(today)
    const end = `${ym}-${String(daysInMonth(ym)).padStart(2, '0')}`
    const [entries, accounts] = await Promise.all([
      this.db
        .from('fin_entries')
        .select('id, description, amount_cents, entry_date, account_id, personal')
        .eq('kind', 'saida')
        .eq('status', 'pago')
        .gte('entry_date', `${ym}-01`)
        .lte('entry_date', end)
        .order('entry_date', { ascending: false })
        .limit(500),
      this.db.from('fin_accounts').select('id, kind'),
    ])
    for (const r of [entries, accounts]) if (r.error) throw new Error(r.error.message)
    const conta = new Set((accounts.data ?? []).filter((a) => a.kind === 'conta').map((a) => a.id as string))
    return (entries.data ?? [])
      .filter((e) => conta.has(e.account_id as string) && !e.personal)
      .map(
        (e) =>
          ({
            id: e.id,
            description: e.description,
            amount_cents: e.amount_cents,
            entry_date: e.entry_date,
          }) as PaidPayment,
      )
  }

  async setEntryStatus(id: string, status: EntryStatus) {
    const { error } = await this.db.from('fin_entries').update({ status }).eq('id', id)
    if (error) fail(error)
  }
  async setEntryPersonal(id: string, personal: boolean) {
    const { error } = await this.db.from('fin_entries').update({ personal }).eq('id', id)
    if (error) fail(error)
  }

  async saveAccount(input: AccountInput) {
    const { id, ...row } = input
    const clean = { ...row, name: row.name.trim() }
    const { error } = id
      ? await this.db.from('fin_accounts').update(clean).eq('id', id)
      : await this.db.from('fin_accounts').insert(clean)
    if (error) fail(error)
  }
  async setAccountArchived(id: string, archived: boolean) {
    const { error } = await this.db
      .from('fin_accounts')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
    if (error) fail(error)
  }

  async saveCategory(input: CategoryInput) {
    const { id, ...row } = input
    const clean = {
      ...row,
      name: row.name.trim(),
      counts_revenue: row.kind === 'entrada' ? row.counts_revenue : true,
      settles_card: row.kind === 'saida' && !!row.settles_card,
      is_aporte: row.kind === 'entrada' && !!row.is_aporte,
      is_extra: row.kind === 'entrada' && !!row.is_extra,
      counts_payroll: row.kind === 'saida' && !!row.counts_payroll,
    }
    const { error } = id
      ? await this.db.from('fin_categories').update(clean).eq('id', id)
      : await this.db.from('fin_categories').insert(clean)
    if (error) fail(error)
  }
  /** Classifica contas de custo (nome do gasto → natureza). Vale para todos os lançamentos com esse nome, passados e futuros. */
  async saveCostAccounts(rows: CostAccountInput[]) {
    if (!rows.length) return
    const clean = rows.map((r) => ({
      key: r.key,
      name: r.name.trim().slice(0, 160) || r.key,
      nature: r.nature,
      fixed_bps: r.nature === 'misto' ? Math.max(0, Math.min(10000, Math.round(r.fixed_bps ?? 0))) : null,
      updated_at: new Date().toISOString(),
    }))
    const { error } = await this.db.from('fin_cost_accounts').upsert(clean, { onConflict: 'key' })
    if (error) fail(error)
  }
  /** Tira a classificação das contas (volta a valer a natureza padrão da categoria, se houver). */
  async clearCostAccounts(keys: string[]) {
    if (!keys.length) return
    const { error } = await this.db.from('fin_cost_accounts').delete().in('key', keys)
    if (error) fail(error)
  }
  /** Natureza padrão de uma categoria de saída (vale para as contas que não têm classificação própria). */
  async setCategoryCostNature(id: string, nature: CostNature | null, fixed_bps: number | null) {
    const { error } = await this.db
      .from('fin_categories')
      .update({
        cost_nature: nature,
        cost_fixed_bps: nature === 'misto' ? Math.max(0, Math.min(10000, Math.round(fixed_bps ?? 0))) : null,
      })
      .eq('id', id)
    if (error) fail(error)
  }
  async setCategoryArchived(id: string, archived: boolean) {
    const { error } = await this.db
      .from('fin_categories')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
    if (error) fail(error)
  }
  async saveFund(input: FundInput) {
    const { id, ...row } = input
    const clean = {
      ...row,
      name: row.name.trim(),
      code: row.code.trim().toUpperCase().slice(0, 3),
      rule_text: row.rule_text.trim(),
    }
    const { error } = id
      ? await this.db.from('fin_funds').update(clean).eq('id', id)
      : await this.db.from('fin_funds').insert(clean)
    if (error) fail(error)
  }
  async setFundArchived(id: string, archived: boolean) {
    const { error } = await this.db
      .from('fin_funds')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
    if (error) fail(error)
  }
  async addFundMove(input: FundMoveInput) {
    const { error } = await this.db
      .from('fin_fund_moves')
      .insert({ ...input, description: input.description.trim(), created_by: await this.me() })
    if (error) fail(error)
  }
  /** Grava a separação de uma entrada (troca só o que ainda está reservado; o total não passa do valor da entrada). */
  async saveEntrySplit(
    entryId: string,
    date: string,
    lines: { fund_id: string; amount_cents: number; description: string }[],
  ) {
    const { error } = await this.db.rpc('fin_save_split', { p_entry: entryId, p_date: date, p_lines: lines })
    if (error) fail(error)
  }
  /** Dá baixa na reserva: o valor foi enviado à caixinha (sai do caixa) na data informada. */
  async sendReserved(ids: string[], date: string, accountId?: string | null) {
    if (!ids.length) return
    const { error } = await this.db
      .from('fin_fund_moves')
      .update({ status: 'aplicado', move_date: date, ...(accountId ? { account_id: accountId } : {}) })
      .in('id', ids)
      .eq('status', 'reservado')
    if (error) fail(error)
  }
  /** Executa resgates programados: o dinheiro voltou para a conta na data informada (a trava de saldo roda aqui). */
  async executeScheduled(ids: string[], date: string) {
    if (!ids.length) return
    const { error } = await this.db
      .from('fin_fund_moves')
      .update({ status: 'aplicado', move_date: date })
      .in('id', ids)
      .eq('status', 'programado')
    if (error) fail(error)
  }
  /** Desfaz um lote de importação: apaga o que ele criou e devolve o que alterou. */
  async undoImportBatch(id: string) {
    const { data, error } = await this.db.rpc('fin_undo_batch', { p_batch: id })
    if (error) fail(error)
    return data as { entries_removed: number; fund_moves_removed: number; entries_restored: number }
  }
  /** Corrige de qual conta corrente saiu (ou voltou) o dinheiro de um movimento de fundo. */
  async setFundMoveAccount(id: string, accountId: string | null) {
    const { error } = await this.db.from('fin_fund_moves').update({ account_id: accountId }).eq('id', id)
    if (error) fail(error)
  }
  async deleteFundMove(id: string) {
    const { error } = await this.db.from('fin_fund_moves').delete().eq('id', id)
    if (error) fail(error, 'apagar')
  }

  async saveSettings(s: Partial<FinSettings>) {
    const { error } = await this.db.from('fin_settings').update(s).eq('id', true)
    if (error) fail(error)
  }
  async saveOpex(input: { id?: string; label: string; amount_cents: number }) {
    const { id, ...row } = input
    const clean = { ...row, label: row.label.trim() }
    const { error } = id
      ? await this.db.from('fin_opex_items').update(clean).eq('id', id)
      : await this.db.from('fin_opex_items').insert(clean)
    if (error) fail(error)
  }
  async deleteOpex(id: string) {
    const { error } = await this.db.from('fin_opex_items').delete().eq('id', id)
    if (error) fail(error, 'apagar')
  }
  async saveMixItem(input: { id?: string; name: string; unit_cents: number }) {
    const { id, ...row } = input
    const clean = { ...row, name: row.name.trim() }
    const { error } = id
      ? await this.db.from('fin_mix_items').update(clean).eq('id', id)
      : await this.db.from('fin_mix_items').insert(clean)
    if (error) fail(error)
  }
  async setMixArchived(id: string, archived: boolean) {
    const { error } = await this.db
      .from('fin_mix_items')
      .update({ archived_at: archived ? new Date().toISOString() : null })
      .eq('id', id)
    if (error) fail(error)
  }
  async setMixQty(month: string, itemId: string, qty: number) {
    const { error } = await this.db
      .from('fin_mix_plan')
      .upsert({ month: `${month}-01`, item_id: itemId, qty: Math.max(0, qty) })
    if (error) fail(error)
  }
  async importStatement(accountId: string, filename: string, lines: ParsedLine[]) {
    const c = this.db
    const dates = lines.map((l) => l.posted_on).sort()
    const imp = await c
      .from('fin_statement_imports')
      .insert({
        account_id: accountId,
        filename,
        period_start: dates[0] ?? null,
        period_end: dates.at(-1) ?? null,
        line_count: lines.length,
        created_by: await this.me(),
      })
      .select('id')
      .single()
    if (imp.error) fail(imp.error)
    const importId = imp.data!.id as string
    // Repetidas (mesmo extrato importado duas vezes) são ignoradas pelo índice único.
    const { data, error } = await c
      .from('fin_statement_lines')
      .upsert(
        lines.map((l) => ({ ...l, import_id: importId, account_id: accountId })),
        { onConflict: 'account_id,fingerprint', ignoreDuplicates: true },
      )
      .select('id')
    if (error) fail(error)
    const added = data?.length ?? 0
    await c.from('fin_statement_imports').update({ line_count: added }).eq('id', importId)
    if (added === 0) await c.from('fin_statement_imports').delete().eq('id', importId)
    return { added, skipped: lines.length - added }
  }
  async confirmLine(line: StatementLine, entry: FinEntry) {
    const c = this.db
    const status: EntryStatus = entry.kind === 'entrada' ? 'recebido' : 'pago'
    const u1 = await c.from('fin_entries').update({ status, account_id: line.account_id }).eq('id', entry.id)
    if (u1.error) fail(u1.error)
    const u2 = await c
      .from('fin_statement_lines')
      .update({ status: 'conciliado', entry_id: entry.id })
      .eq('id', line.id)
    if (u2.error) fail(u2.error)
  }
  async createEntryFromLine(line: StatementLine, categoryId: string, description: string) {
    const c = this.db
    const kind: EntryKind = line.amount_cents > 0 ? 'entrada' : 'saida'
    const ins = await c
      .from('fin_entries')
      .insert({
        kind,
        description: description.trim(),
        amount_cents: Math.abs(line.amount_cents),
        entry_date: line.posted_on,
        status: kind === 'entrada' ? 'recebido' : 'pago',
        category_id: categoryId,
        account_id: line.account_id,
        personal: false,
        created_by: await this.me(),
      })
      .select('id')
      .single()
    if (ins.error) fail(ins.error)
    const u = await c
      .from('fin_statement_lines')
      .update({ status: 'conciliado', entry_id: ins.data!.id })
      .eq('id', line.id)
    if (u.error) fail(u.error)
  }
  /** Aprova várias linhas de uma vez (criar lançamento, casar com um existente ou ignorar). */
  async approveLines(list: Approval[]): Promise<ApprovalUndo> {
    const c = this.db
    const undo: ApprovalUndo = { lineIds: list.map((a) => a.line.id), created: [], matched: [] }
    try {
      const creates = list.filter((a): a is Extract<Approval, { kind: 'create' }> => a.kind === 'create')
      if (creates.length) {
        const by = await this.me()
        const ins = await c
          .from('fin_entries')
          .insert(
            creates.map(({ line, categoryId, title, note }) => {
              const kind: EntryKind = line.amount_cents > 0 ? 'entrada' : 'saida'
              return {
                kind,
                description: title.trim(),
                amount_cents: Math.abs(line.amount_cents),
                entry_date: line.posted_on,
                status: kind === 'entrada' ? 'recebido' : 'pago',
                category_id: categoryId,
                account_id: line.account_id,
                personal: false,
                notes: note ?? null,
                created_by: by,
              }
            }),
          )
          .select('id')
        if (ins.error) fail(ins.error)
        const ids = (ins.data ?? []).map((r) => r.id as string)
        undo.created = ids
        await inChunks(
          creates.map((a, i) => ({ line: a.line, id: ids[i] })),
          8,
          (x) =>
            c
              .from('fin_statement_lines')
              .update({ status: 'conciliado', entry_id: x.id })
              .eq('id', x.line.id),
        )
      }
      const matches = list.filter((a): a is Extract<Approval, { kind: 'match' }> => a.kind === 'match')
      await inChunks(matches, 8, async ({ line, entry }) => {
        undo.matched.push({ id: entry.id, status: entry.status, account_id: entry.account_id })
        const u1 = await c
          .from('fin_entries')
          .update({ status: entry.kind === 'entrada' ? 'recebido' : 'pago', account_id: line.account_id })
          .eq('id', entry.id)
        if (u1.error) return u1
        return c
          .from('fin_statement_lines')
          .update({ status: 'conciliado', entry_id: entry.id })
          .eq('id', line.id)
      })
      const ignored = list.filter((a) => a.kind === 'ignore').map((a) => a.line.id)
      if (ignored.length) {
        const u = await c
          .from('fin_statement_lines')
          .update({ status: 'ignorado', entry_id: null })
          .in('id', ignored)
        if (u.error) fail(u.error)
      }
      await this.recordFeedback(list)
      return undo
    } catch (e) {
      // Falha no meio: devolve o que já tinha sido feito para a fila não ficar pela metade.
      await this.undoApproval(undo).catch(() => {})
      throw e
    }
  }

  /** Registra se a sugestão foi aceita como veio. Falha aqui nunca atrapalha a aprovação. */
  private async recordFeedback(list: Approval[]) {
    const rows = list.flatMap((a) => {
      if (!a.suggested) return []
      const action = a.kind === 'create' ? 'criar' : a.kind === 'ignore' ? 'ignorar' : 'casar'
      const final = a.kind === 'create' ? a.categoryId : a.kind === 'match' ? a.entry.category_id : null
      const accepted =
        a.suggested.action === action && (action !== 'criar' || a.suggested.categoryId === final)
      return [
        {
          line_id: a.line.id,
          source: a.suggested.source,
          suggested_action: a.suggested.action,
          suggested_category_id: a.suggested.categoryId,
          final_action: action,
          final_category_id: final,
          accepted,
        },
      ]
    })
    if (rows.length)
      await this.db
        .from('fin_classify_feedback')
        .insert(rows)
        .then(
          () => {},
          () => {},
        )
  }

  async undoApproval(u: ApprovalUndo) {
    const c = this.db
    const a = await c
      .from('fin_statement_lines')
      .update({ status: 'pendente', entry_id: null })
      .in('id', u.lineIds)
    if (a.error) fail(a.error)
    await inChunks(u.matched, 8, (m) =>
      c.from('fin_entries').update({ status: m.status, account_id: m.account_id }).eq('id', m.id),
    )
    if (u.created.length) {
      const d = await c.from('fin_entries').delete().in('id', u.created)
      if (d.error) fail(d.error)
    }
  }
  /** Apaga linhas do extrato (enviadas por engano ou erradas). Lançamentos já criados por elas continuam. */
  async deleteStatementLines(ids: string[]) {
    for (let i = 0; i < ids.length; i += 100) {
      const { error } = await this.db
        .from('fin_statement_lines')
        .delete()
        .in('id', ids.slice(i, i + 100))
      if (error) fail(error)
    }
  }
  /** Apaga uma importação inteira (e todas as suas linhas). Lançamentos já criados a partir dela continuam. */
  async deleteStatementImport(id: string) {
    const { error } = await this.db.from('fin_statement_imports').delete().eq('id', id)
    if (error) fail(error)
  }
  async setLineStatus(id: string, status: 'pendente' | 'ignorado') {
    const { error } = await this.db
      .from('fin_statement_lines')
      .update({ status, entry_id: null })
      .eq('id', id)
    if (error) fail(error)
  }

  // // Balanço do ano: tudo o que entrou e saiu do caixa no ano, mês a mês, com filtros e grupos de análise.
  // // Mesmas regras da Visão geral: regime de caixa (o que entrou/saiu das contas); fatura de cartão repartida
  // // pelas categorias dos itens (costEntries); aporte, reembolso e rendimento não contam como faturamento.
  // import { supabase } from '../../../lib/supabase'
  async loadGroups(): Promise<FinGroup[]> {
    const { data, error } = await this.db
      .from('fin_groups')
      .select('id, name, kind, category_ids, keywords, position')
      .order('position')
      .order('name')
    if (error) throw new Error(error.message)
    return (data ?? []) as FinGroup[]
  }

  async saveGroup(g: Omit<FinGroup, 'id'> & { id?: string }) {
    const row = {
      name: g.name.trim(),
      kind: g.kind,
      category_ids: g.category_ids,
      keywords: g.keywords
        .map((k) => k.trim())
        .filter(Boolean)
        .slice(0, 30),
      position: g.position,
    }
    const { error } = g.id
      ? await this.db.from('fin_groups').update(row).eq('id', g.id)
      : await this.db.from('fin_groups').insert(row)
    if (error) throw new Error(error.message)
  }

  async deleteGroup(id: string) {
    const { error } = await this.db.from('fin_groups').delete().eq('id', id)
    if (error) throw new Error(error.message)
  }

  async loadRules(): Promise<FinRule[]> {
    const { data, error } = await this.db
      .from('fin_classify_rules')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) fail(error)
    return (data ?? []) as FinRule[]
  }

  async createRule(c: RuleCandidate) {
    const { error } = await this.db.from('fin_classify_rules').upsert(
      {
        dir: c.dir,
        counterparty: c.counterparty,
        action: c.action,
        category_id: c.categoryId,
        title: c.title,
        min_cents: c.minCents,
        max_cents: c.maxCents,
        active: true,
      },
      { onConflict: 'dir,counterparty' },
    )
    if (error) fail(error)
  }
  async setRuleActive(id: string, active: boolean) {
    const { error } = await this.db.from('fin_classify_rules').update({ active }).eq('id', id)
    if (error) fail(error)
  }
  async deleteRule(id: string) {
    const { error } = await this.db.from('fin_classify_rules').delete().eq('id', id)
    if (error) fail(error)
  }

  async feedbackStats(): Promise<FeedbackStats> {
    const stats: FeedbackStats = { regra: { total: 0, accepted: 0 }, ia: { total: 0, accepted: 0 } }
    const since = new Date(Date.now() - 30 * 86_400_000).toISOString()
    const { data } = await this.db
      .from('fin_classify_feedback')
      .select('source, accepted')
      .gte('created_at', since)
      .limit(5000)
    for (const r of (data ?? []) as { source: 'regra' | 'ia'; accepted: boolean }[]) {
      stats[r.source].total += 1
      if (r.accepted) stats[r.source].accepted += 1
    }
    return stats
  }

  async insertEntryRows(rows: NewEntryRow[]) {
    if (!rows.length) return
    const by = await this.me()
    const { error } = await this.db.from('fin_entries').insert(rows.map((r) => ({ ...r, created_by: by })))
    if (error) fail(error)
  }

  async insertCategories(rows: NewCategoryRow[]) {
    if (!rows.length) return
    const { error } = await this.db.from('fin_categories').insert(rows)
    if (error) fail(error)
  }

  async insertMixItems(rows: { name: string; unit_cents: number; position: number }[]) {
    if (!rows.length) return
    const { error } = await this.db.from('fin_mix_items').insert(rows)
    if (error) fail(error)
  }

  async pendingLines(accountId: string): Promise<StatementLine[]> {
    const { data, error } = await this.db
      .from('fin_statement_lines')
      .select('*')
      .eq('account_id', accountId)
      .eq('status', 'pendente')
      .limit(2000)
    if (error) fail(error)
    return (data ?? []) as StatementLine[]
  }

  async categoryKinds(): Promise<Map<string, string>> {
    const { data, error } = await this.db.from('fin_categories').select('id, kind').is('archived_at', null)
    if (error) fail(error)
    return new Map((data ?? []).map((c) => [c.id as string, c.kind as string]))
  }
}
