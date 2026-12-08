// Portas de Finanças. Os casos de uso (finance-api.ts) só conhecem estas interfaces; os adaptadores concretos
// (Supabase, Edge Functions, PDF/OCR do navegador) ficam em infrastructure/ e são ligados em src/app.
//
// Convenção herdada do módulo de referência: as operações LANÇAM Error com a mensagem pronta para a tela
// (as telas usam useRun, que mostra a mensagem). Leituras devolvem os dados já tipados.
import type { FeedbackStats } from '../domain/ai'
import type { FinGroup, Insight, insightsPayload } from '../domain/annual'
import type { CostNature } from '../domain/costs'
import type {
  AccountInput,
  Approval,
  ApprovalUndo,
  DuePayment,
  EntryInput,
  EntryKind,
  EntryStatus,
  FinData,
  FinEntry,
  FinSettings,
  FundInput,
  PaidPayment,
  ParsedLine,
  ReceivedSummary,
  StatementLine,
  SystemReceipt,
  WaitingBarterProduct,
} from '../domain/finance'
import type { FinRule } from '../domain/rules'
import type { RuleCandidate } from '../domain/learn'

/** Linha pronta para gravar um lançamento vindo de outro módulo (recebimento, permuta). */
export interface NewEntryRow {
  kind: EntryKind
  description: string
  amount_cents: number
  entry_date: string
  status: EntryStatus
  category_id: string
  account_id: string
  payment_method: string
  personal: boolean
  notes: string | null
  source_kind: string
  source_ref: string
  installment_no: number | null
  installments_total: number | null
}

export interface NewCategoryRow {
  kind: EntryKind
  name: string
  counts_revenue: boolean
  is_aporte: boolean
  is_extra: boolean
  counts_payroll: boolean
  settles_card: boolean
  position: number
}

export interface CategoryInput {
  id?: string
  kind: EntryKind
  name: string
  counts_revenue: boolean
  settles_card?: boolean
  is_aporte?: boolean
  is_extra?: boolean
  counts_payroll?: boolean
}

export interface FundMoveInput {
  fund_id: string
  move_date: string
  description: string
  amount_cents: number
  status?: 'aplicado' | 'programado'
  account_id?: string | null
}

export interface CostAccountInput {
  key: string
  name: string
  nature: CostNature
  fixed_bps: number | null
}

/** Porta de saída: o caixa da empresa no banco (tabelas fin_*, com RLS). */
export interface FinanceRepository {
  load(): Promise<FinData>

  // Lançamentos
  saveEntry(input: EntryInput): Promise<void>
  createEntries(list: EntryInput[]): Promise<void>
  insertEntryRows(rows: NewEntryRow[]): Promise<void>
  deleteEntry(id: string): Promise<void>
  setEntryStatus(id: string, status: EntryStatus): Promise<void>
  setEntryPersonal(id: string, personal: boolean): Promise<void>
  /** Saídas em conta em aberto ou programadas até o fim do mês de `today` (inclui vencidas). */
  loadDuePayments(today: string): Promise<DuePayment[]>
  /** Saídas pagas em conta no mês de `today` (sem itens de cartão nem gastos pessoais). */
  loadMonthPaid(today: string): Promise<PaidPayment[]>

  // Cadastros
  saveAccount(input: AccountInput): Promise<void>
  setAccountArchived(id: string, archived: boolean): Promise<void>
  saveCategory(input: CategoryInput): Promise<void>
  insertCategories(rows: NewCategoryRow[]): Promise<void>
  setCategoryArchived(id: string, archived: boolean): Promise<void>
  setCategoryCostNature(id: string, nature: CostNature | null, fixedBps: number | null): Promise<void>
  saveCostAccounts(rows: CostAccountInput[]): Promise<void>
  clearCostAccounts(keys: string[]): Promise<void>

  // Fundos e reservas
  saveFund(input: FundInput): Promise<void>
  setFundArchived(id: string, archived: boolean): Promise<void>
  addFundMove(input: FundMoveInput): Promise<void>
  saveEntrySplit(
    entryId: string,
    date: string,
    lines: { fund_id: string; amount_cents: number; description: string }[],
  ): Promise<void>
  sendReserved(ids: string[], date: string, accountId?: string | null): Promise<void>
  executeScheduled(ids: string[], date: string): Promise<void>
  setFundMoveAccount(id: string, accountId: string | null): Promise<void>
  deleteFundMove(id: string): Promise<void>
  undoImportBatch(
    id: string,
  ): Promise<{ entries_removed: number; fund_moves_removed: number; entries_restored: number }>

  // Metas e planejamento
  saveSettings(settings: Partial<FinSettings>): Promise<void>
  saveOpex(input: { id?: string; label: string; amount_cents: number }): Promise<void>
  deleteOpex(id: string): Promise<void>
  saveMixItem(input: { id?: string; name: string; unit_cents: number }): Promise<void>
  insertMixItems(rows: { name: string; unit_cents: number; position: number }[]): Promise<void>
  setMixArchived(id: string, archived: boolean): Promise<void>
  setMixQty(month: string, itemId: string, qty: number): Promise<void>

  // Extratos e conciliação
  importStatement(
    accountId: string,
    filename: string,
    lines: ParsedLine[],
  ): Promise<{ added: number; skipped: number }>
  confirmLine(line: StatementLine, entry: FinEntry): Promise<void>
  createEntryFromLine(line: StatementLine, categoryId: string, description: string): Promise<void>
  /** Aprova várias linhas (criar, casar ou ignorar); se algo falhar no meio, desfaz o que já tinha feito. */
  approveLines(list: Approval[]): Promise<ApprovalUndo>
  undoApproval(undo: ApprovalUndo): Promise<void>
  deleteStatementLines(ids: string[]): Promise<void>
  deleteStatementImport(id: string): Promise<void>
  setLineStatus(id: string, status: 'pendente' | 'ignorado'): Promise<void>
  pendingLines(accountId: string): Promise<StatementLine[]>
  /** Tipo (entrada/saída) de cada categoria ativa. */
  categoryKinds(): Promise<Map<string, string>>
  /** Sugestões aceitas como vieram nos últimos 30 dias. */
  feedbackStats(): Promise<FeedbackStats>

  // Grupos de análise e regras de conciliação
  loadGroups(): Promise<FinGroup[]>
  saveGroup(group: Omit<FinGroup, 'id'> & { id?: string }): Promise<void>
  deleteGroup(id: string): Promise<void>
  loadRules(): Promise<FinRule[]>
  createRule(candidate: RuleCandidate): Promise<void>
  setRuleActive(id: string, active: boolean): Promise<void>
  deleteRule(id: string): Promise<void>
}

/**
 * Porta de saída: recebimentos de clientes registrados em OUTRO módulo (no projeto de referência, a central de
 * Pagamentos). `available = false` quando a aplicação não tem esse módulo: as telas escondem a importação.
 */
export interface ReceiptsSource {
  readonly available: boolean
  pending(entries: FinEntry[]): Promise<SystemReceipt[]>
  waitingBarter(): Promise<WaitingBarterProduct[]>
  monthReceived(today: string): Promise<ReceivedSummary>
}

/** Porta de saída: catálogo de produtos/serviços com preço (para montar o mix de vendas das Metas). */
export interface ProductCatalog {
  readonly available: boolean
  activeProducts(): Promise<{ name: string; price_cents: number }[]>
}

/** Imagem pronta para a IA (base64 sem prefixo). */
export interface AiImage {
  mime: 'image/jpeg' | 'image/png' | 'image/webp'
  data: string
}

export interface ClassifyLineInput {
  id: string
  description: string
  amount_cents: number
  date: string
  examples: { description: string; category_id: string | null; ignored: boolean; title: string }[]
}

export interface ClassifyItem {
  id: string
  action: 'criar' | 'ignorar'
  category_id: string | null
  title: string
  confidence: number
  reason: string
}

/** O que a leitura de prints devolve (já conferido pelo servidor). */
export interface ImageReadResponse {
  lines: {
    date: string | null
    time: string | null
    description: string
    amount_cents: number
    direction_sure: boolean
    installment_no: number | null
    installments_total: number | null
  }[]
  dayBalances: { date: string; balance_cents: number }[]
  dueDate: string | null
  invoiceTotal: number | null
  note: string | null
}

/** Porta de saída: a IA de Finanças (Central de IA, pelas Edge Functions finance-ai e finance-read-image). */
export interface FinanceAiGateway {
  /** Há modelo para classificar o extrato? */
  classifyAvailable(): Promise<boolean>
  /** Há modelo para ler prints? */
  visionAvailable(): Promise<boolean>
  classify(lines: ClassifyLineInput[]): Promise<ClassifyItem[]>
  insights(
    payload: ReturnType<typeof insightsPayload>,
    question: string,
  ): Promise<{ summary: string; insights: Insight[] }>
  readImages(images: AiImage[], mode: 'conta' | 'cartao', today: string): Promise<ImageReadResponse>
}

/** PDF protegido por senha (incorrect = a senha informada não abriu). */
export class PdfPasswordError extends Error {
  readonly incorrect: boolean
  constructor(incorrect: boolean) {
    super(incorrect ? 'Senha incorreta.' : 'Este PDF é protegido por senha.')
    this.incorrect = incorrect
  }
}

/** O PDF não tem texto (digitalizado) ou não abriu: dá para tentar ler as páginas como imagem. */
export class PdfUnreadableError extends Error {}

/** Porta de saída: leitura de documentos no navegador (texto e páginas de PDF, OCR de prints, imagem para a IA). */
export interface DocumentReader {
  extractPdfText(file: File, password?: string): Promise<string>
  renderPdfPages(file: File, password?: string, max?: number): Promise<AiImage[]>
  extractImageText(file: File, onProgress?: (pct: number) => void): Promise<string>
  /** Reduz a imagem (lado maior `maxSide`) e codifica para a IA. */
  prepareImage(file: File, maxSide: number): Promise<AiImage>
}
