// Adaptadores EM MEMÓRIA das portas de Finanças — testam casos de uso e telas sem Supabase nem rede. Só o que os
// testes usam está simulado; o resto lança "não simulado" (fica claro quando um teste precisa de mais).
import { createFinanceApi } from '../application/finance-api'
import type {
  DocumentReader,
  FinanceAiGateway,
  FinanceRepository,
  NewCategoryRow,
} from '../application/ports'
import type { AccountInput, EntryInput, FinData, FinEntry, StatementLine } from '../domain/finance'
import type { FinRule } from '../domain/rules'

export function emptyFinData(): FinData {
  return {
    costAccounts: [],
    accounts: [],
    categories: [],
    entries: [],
    funds: [],
    moves: [],
    settings: {
      revenue_goal_cents: 0,
      break_even_cents: 0,
      mei_limit_cents: 8_100_000,
      show_projection: true,
      tax_regime: 'simples',
      simples_annex: 'fator_r',
      activity_start: null,
      simples_rate_bps: null,
    },
    opex: [],
    mixItems: [],
    mixPlan: [],
    lines: [],
    imports: [],
    batches: [],
  }
}

const notSimulated = (what: string) => () => {
  throw new Error(`${what}: não simulado no fake.`)
}

/** Repositório em memória. `calls` registra as operações, para os testes conferirem. */
export function createFakeRepository(initial: FinData = emptyFinData()) {
  const data = structuredClone(initial)
  const calls: string[] = []
  const rules: FinRule[] = []
  let seq = 0
  const id = (p: string) => `${p}-${++seq}`

  const base: Partial<FinanceRepository> = {
    async load() {
      calls.push('load')
      return structuredClone(data)
    },
    async saveAccount(input: AccountInput) {
      calls.push(`saveAccount:${input.name}`)
      const { id: given, ...rest } = input
      if (given)
        Object.assign(
          data.accounts.find((a) => a.id === given)!,
          rest,
        )
      else data.accounts.push({ ...rest, id: id('acc'), position: data.accounts.length, archived_at: null })
    },
    async insertCategories(rows: NewCategoryRow[]) {
      calls.push(`insertCategories:${rows.length}`)
      for (const r of rows)
        data.categories.push({
          ...r,
          id: id('cat'),
          cost_nature: null,
          cost_fixed_bps: null,
          archived_at: null,
        })
    },
    async saveEntry(input: EntryInput) {
      calls.push(`saveEntry:${input.description}`)
      const { id: given, ...rest } = input
      if (given)
        Object.assign(
          data.entries.find((e) => e.id === given)!,
          rest,
        )
      else data.entries.push({ ...rest, id: id('e'), source_kind: null, source_ref: null } as FinEntry)
    },
    async createEntries(list: EntryInput[]) {
      calls.push(`createEntries:${list.length}`)
      for (const { id: _id, ...rest } of list)
        data.entries.push({ ...rest, id: id('e'), source_kind: null, source_ref: null } as FinEntry)
    },
    async deleteEntry(entryId: string) {
      calls.push(`deleteEntry:${entryId}`)
      data.entries.splice(
        data.entries.findIndex((e) => e.id === entryId),
        1,
      )
    },
    async setEntryStatus(entryId, status) {
      calls.push(`setEntryStatus:${entryId}:${status}`)
      data.entries.find((e) => e.id === entryId)!.status = status
    },
    async loadDuePayments(today) {
      const end = `${today.slice(0, 7)}-31`
      return data.entries
        .filter(
          (e) =>
            e.kind === 'saida' &&
            (e.status === 'em_aberto' || e.status === 'programado') &&
            e.entry_date <= end,
        )
        .map((e) => ({
          id: e.id,
          description: e.description,
          amount_cents: e.amount_cents,
          entry_date: e.entry_date,
          status: e.status,
          category: data.categories.find((c) => c.id === e.category_id)?.name ?? null,
          account: data.accounts.find((a) => a.id === e.account_id)?.name ?? '',
        }))
    },
    async loadMonthPaid(today) {
      return data.entries
        .filter(
          (e) => e.kind === 'saida' && e.status === 'pago' && e.entry_date.startsWith(today.slice(0, 7)),
        )
        .map((e) => ({
          id: e.id,
          description: e.description,
          amount_cents: e.amount_cents,
          entry_date: e.entry_date,
        }))
    },
    async importStatement(accountId, filename, lines) {
      calls.push(`importStatement:${filename}:${lines.length}`)
      const importId = id('imp')
      for (const l of lines)
        data.lines.push({
          ...l,
          id: id('line'),
          import_id: importId,
          account_id: accountId,
          status: 'pendente',
          entry_id: null,
        })
      return { added: lines.length, skipped: 0 }
    },
    async pendingLines(accountId): Promise<StatementLine[]> {
      return data.lines.filter((l) => l.account_id === accountId && l.status === 'pendente')
    },
    async categoryKinds() {
      return new Map(data.categories.map((c) => [c.id, c.kind]))
    },
    async loadRules() {
      return rules
    },
    async approveLines(list) {
      calls.push(`approveLines:${list.map((a) => a.kind).join(',')}`)
      for (const a of list)
        data.lines.find((l) => l.id === a.line.id)!.status = a.kind === 'ignore' ? 'ignorado' : 'conciliado'
      return { lineIds: list.map((a) => a.line.id), created: [], matched: [] }
    },
  }
  const repository = new Proxy(base, {
    get: (target, key: string) =>
      key in target ? target[key as keyof FinanceRepository] : notSimulated(key),
  }) as FinanceRepository
  return { repository, data, calls, rules }
}

const noAi: FinanceAiGateway = {
  classifyAvailable: async () => false,
  visionAvailable: async () => false,
  classify: notSimulated('classify'),
  insights: notSimulated('insights'),
  readImages: notSimulated('readImages'),
}

const noDocuments: DocumentReader = {
  extractPdfText: notSimulated('extractPdfText'),
  renderPdfPages: notSimulated('renderPdfPages'),
  extractImageText: notSimulated('extractImageText'),
  prepareImage: notSimulated('prepareImage'),
}

/** API de Finanças inteira sobre o repositório em memória (sem IA, recebimentos nem catálogo). */
export function createFakeFinance(initial?: FinData) {
  const fake = createFakeRepository(initial)
  const api = createFinanceApi({
    repository: fake.repository,
    receipts: {
      available: false,
      pending: async () => [],
      waitingBarter: async () => [],
      monthReceived: notSimulated('monthReceived'),
    },
    catalog: { available: false, activeProducts: async () => [] },
    ai: noAi,
    documents: noDocuments,
  })
  return { ...fake, api }
}
