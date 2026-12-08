// Casos de uso de Finanças: a API que as telas usam (`useFinance()`), com os mesmos nomes do módulo de
// referência. Orquestra as portas e as regras puras do domínio; não sabe de Supabase nem de React.
import type { AiSuggestion } from '../domain/ai'
import { decisionsFrom, examplesFor } from '../domain/learn'
import {
  receiptEntryRows,
  suggestedCategoryRows,
  todayIso,
  type FinCategory,
  type FinData,
  type MixItem,
  type ParsedLine,
  type ReceiptChoice,
  type ReceivedSummary,
  type StatementLine,
  type SystemReceipt,
} from '../domain/finance'
import { autoApprovals } from '../domain/rules'
import { parseStatementContent } from '../domain/statements'
import type { DraftLine } from '../domain/text-import'
import { mergeInOrder, type PartRead } from '../domain/vision'
import type {
  AiImage,
  DocumentReader,
  FinanceAiGateway,
  FinanceRepository,
  ProductCatalog,
  ReceiptsSource,
} from './ports'

export interface FinancePorts {
  readonly repository: FinanceRepository
  readonly receipts: ReceiptsSource
  readonly catalog: ProductCatalog
  readonly ai: FinanceAiGateway
  readonly documents: DocumentReader
}

/** Até 50 linhas por chamada à IA de classificação. */
const CLASSIFY_CHUNK = 50
/** Prints de celular têm ~2500px: manter a resolução evita confundir 3/8, 1/7 e vírgula/ponto. */
const PRINT_MAX_SIDE = 2600

export function createFinanceApi({ repository: repo, receipts, catalog, ai, documents }: FinancePorts) {
  async function readImagesDataWithAi(
    images: AiImage[],
    mode: 'conta' | 'cartao',
    today: string,
  ): Promise<PartRead> {
    const r = await ai.readImages(images, mode, today)
    const lines: DraftLine[] = r.lines.map((l) => ({
      date: l.date ?? '',
      time: l.time ?? null,
      description: l.description,
      amount_cents: l.amount_cents,
      installment_no: l.installment_no,
      installments_total: l.installments_total,
      uncertain: !l.date,
      dirUnsure: l.direction_sure === false,
    }))
    return {
      lines,
      format: 'visao',
      dueDate: r.dueDate,
      invoiceTotal: r.invoiceTotal,
      declared: null,
      dayBalances: r.dayBalances,
      note: r.note,
    }
  }

  async function applyAutoRules(accountId: string) {
    const rules = (await repo.loadRules()).filter((r) => r.active)
    if (!rules.length) return { count: 0, undo: null }
    const [lines, kinds] = await Promise.all([repo.pendingLines(accountId), repo.categoryKinds()])
    const list = autoApprovals(rules, lines, kinds)
    if (!list.length) return { count: 0, undo: null }
    return { count: list.length, undo: await repo.approveLines(list) }
  }

  return {
    // Leitura e lançamentos ------------------------------------------------------------------
    loadFinance: () => repo.load(),
    saveEntry: repo.saveEntry.bind(repo),
    createEntries: repo.createEntries.bind(repo),
    async importCardEntries(list: Parameters<FinanceRepository['createEntries']>[0]) {
      if (!list.length) return 0
      await repo.createEntries(list)
      return list.length
    },
    deleteEntry: repo.deleteEntry.bind(repo),
    setEntryStatus: repo.setEntryStatus.bind(repo),
    setEntryPersonal: repo.setEntryPersonal.bind(repo),

    // Cadastros ------------------------------------------------------------------------------
    saveAccount: repo.saveAccount.bind(repo),
    setAccountArchived: repo.setAccountArchived.bind(repo),
    saveCategory: repo.saveCategory.bind(repo),
    setCategoryArchived: repo.setCategoryArchived.bind(repo),
    setCategoryCostNature: repo.setCategoryCostNature.bind(repo),
    saveCostAccounts: repo.saveCostAccounts.bind(repo),
    clearCostAccounts: repo.clearCostAccounts.bind(repo),
    /** Cria as categorias sugeridas que ainda faltam; devolve quantas. */
    async seedSuggestedCategories(existing: FinCategory[]) {
      const rows = suggestedCategoryRows(existing)
      if (!rows.length) return 0
      await repo.insertCategories(rows)
      return rows.length
    },

    // Fundos -----------------------------------------------------------------------------------
    saveFund: repo.saveFund.bind(repo),
    setFundArchived: repo.setFundArchived.bind(repo),
    addFundMove: repo.addFundMove.bind(repo),
    saveEntrySplit: repo.saveEntrySplit.bind(repo),
    sendReserved: repo.sendReserved.bind(repo),
    executeScheduled: repo.executeScheduled.bind(repo),
    undoImportBatch: repo.undoImportBatch.bind(repo),
    setFundMoveAccount: repo.setFundMoveAccount.bind(repo),
    deleteFundMove: repo.deleteFundMove.bind(repo),

    // Metas ------------------------------------------------------------------------------------
    saveSettings: repo.saveSettings.bind(repo),
    saveOpex: repo.saveOpex.bind(repo),
    deleteOpex: repo.deleteOpex.bind(repo),
    saveMixItem: repo.saveMixItem.bind(repo),
    setMixArchived: repo.setMixArchived.bind(repo),
    setMixQty: repo.setMixQty.bind(repo),
    /** Há catálogo de produtos para importar no mix? */
    catalogAvailable: catalog.available,
    /** Copia os produtos ativos do catálogo que ainda não estão no mix; devolve quantos. */
    async importMixFromProducts(existing: MixItem[]) {
      if (!catalog.available) return 0
      const has = new Set(existing.map((m) => m.name.toLowerCase()))
      const rows = (await catalog.activeProducts())
        .filter((p) => p.price_cents > 0 && !has.has(p.name.toLowerCase()))
        .map((p, i) => ({ name: p.name, unit_cents: p.price_cents, position: existing.length + i }))
      if (!rows.length) return 0
      await repo.insertMixItems(rows)
      return rows.length
    },

    // Recebimentos de outros módulos ----------------------------------------------------------
    receiptsAvailable: receipts.available,
    pendingSystemReceipts: (entries: FinData['entries']) =>
      receipts.available ? receipts.pending(entries) : Promise.resolve([] as SystemReceipt[]),
    waitingBarterProducts: () => (receipts.available ? receipts.waitingBarter() : Promise.resolve([])),
    /** Cada recebimento tem o seu segmento (categoria de entrada): uma importação pode misturar segmentos. */
    async importSystemReceipts(
      items: {
        receipt: SystemReceipt
        choice: ReceiptChoice
        categoryId: string
        proLaboreCategoryId?: string
      }[],
      accountId: string,
    ) {
      if (!items.length) return 0
      const rows = items.flatMap((i) =>
        receiptEntryRows(i.receipt, i.choice, accountId, i.categoryId, undefined, i.proLaboreCategoryId),
      )
      await repo.insertEntryRows(rows)
      return items.length
    },

    // Extratos e conciliação ------------------------------------------------------------------
    async parseStatementFile(file: File): Promise<ParsedLine[]> {
      return parseStatementContent(file.name, await file.text())
    },
    importStatement: repo.importStatement.bind(repo),
    /** Importa o extrato e já aplica as regras. Falha nas regras nunca desfaz a importação. */
    async importStatementWithRules(accountId: string, filename: string, lines: ParsedLine[]) {
      const res = await repo.importStatement(accountId, filename, lines)
      const auto = res.added
        ? await applyAutoRules(accountId).then(
            (r) => r.count,
            () => 0,
          )
        : 0
      return { ...res, auto }
    },
    applyAutoRules,
    confirmLine: repo.confirmLine.bind(repo),
    createEntryFromLine: repo.createEntryFromLine.bind(repo),
    approveLines: repo.approveLines.bind(repo),
    undoApproval: repo.undoApproval.bind(repo),
    deleteStatementLines: repo.deleteStatementLines.bind(repo),
    deleteStatementImport: repo.deleteStatementImport.bind(repo),
    setLineStatus: repo.setLineStatus.bind(repo),
    feedbackStats: () => repo.feedbackStats(),
    loadRules: () => repo.loadRules(),
    createRule: repo.createRule.bind(repo),
    setRuleActive: repo.setRuleActive.bind(repo),
    deleteRule: repo.deleteRule.bind(repo),

    // IA ---------------------------------------------------------------------------------------
    financeAiAvailable: () => ai.classifyAvailable().catch(() => false),
    /** Uma chamada por até 50 linhas; cada linha leva as decisões anteriores mais parecidas como exemplo. */
    async classifyWithAi(lines: StatementLine[], data: FinData): Promise<Map<string, AiSuggestion>> {
      const history = decisionsFrom(data)
      const out = new Map<string, AiSuggestion>()
      for (let i = 0; i < lines.length; i += CLASSIFY_CHUNK) {
        const batch = lines.slice(i, i + CLASSIFY_CHUNK).map((l) => ({
          id: l.id,
          description: l.description,
          amount_cents: l.amount_cents,
          date: l.posted_on,
          examples: examplesFor(l, history),
        }))
        for (const r of await ai.classify(batch))
          out.set(r.id, {
            action: r.action,
            categoryId: r.category_id,
            title: r.title,
            confidence: r.confidence,
            reason: r.reason,
          })
      }
      return out
    },
    annualInsights: ai.insights.bind(ai),
    visionAvailable: () => ai.visionAvailable().catch(() => false),
    readImagesDataWithAi,
    /** Lê um print (um pedido por imagem: mais preciso, e cada print cabe no limite do pedido). */
    async readImageWithAi(file: File, mode: 'conta' | 'cartao', today: string): Promise<PartRead> {
      return readImagesDataWithAi([await documents.prepareImage(file, PRINT_MAX_SIDE)], mode, today)
    },
    /** Páginas de um PDF, de 3 em 3, juntando o resultado na ordem das páginas. */
    async readPdfPagesWithAi(
      pages: AiImage[],
      mode: 'conta' | 'cartao',
      today: string,
      onProgress?: (done: number, total: number) => void,
    ): Promise<PartRead> {
      const parts: PartRead[] = []
      for (let i = 0; i < pages.length; i += 3) {
        onProgress?.(i, pages.length)
        parts.push(await readImagesDataWithAi(pages.slice(i, i + 3), mode, today))
      }
      return mergeInOrder(parts)
    },
    extractPdfText: documents.extractPdfText.bind(documents),
    renderPdfPages: documents.renderPdfPages.bind(documents),
    extractImageText: documents.extractImageText.bind(documents),

    // Balanço do ano ---------------------------------------------------------------------------
    loadGroups: () => repo.loadGroups(),
    saveGroup: repo.saveGroup.bind(repo),
    deleteGroup: repo.deleteGroup.bind(repo),

    // Início do painel -------------------------------------------------------------------------
    loadDuePayments: (today = todayIso()) => repo.loadDuePayments(today),
    loadMonthPaid: (today = todayIso()) => repo.loadMonthPaid(today),
    /** O que entrou de clientes no mês (null = a aplicação não tem módulo de recebimentos). */
    loadMonthReceived: (today = todayIso()): Promise<ReceivedSummary | null> =>
      receipts.available ? receipts.monthReceived(today) : Promise.resolve(null),
  }
}

export type FinanceApi = ReturnType<typeof createFinanceApi>
