// Projeção e parcelamento de lançamentos que já existem.
//  - Projetar (planProjection): copia o lançamento para meses/anos à frente, sem numerar. Conta fixa (internet nos
//    próximos 12 meses), renovação anual, um lançamento "daqui a 6 meses".
//  - Parcelar (planInstallments): diz que o lançamento é a parcela N de T. Cria as que faltam à frente, renomeia as
//    irmãs e remove as que passam do total — serve para parcelar e para corrigir (5 para 6, 6 para 5).
import { addMonthsToDate, isDone, ymOf, type EntryInput, type FinEntry } from './finance'

export const MAX_PROJECTION = 60

const SUFFIX = /\s*\(\d+\/\d+\)\s*$/
/** Descrição sem o "(2/5)" do final. */
export const baseDescription = (description: string) => description.replace(SUFFIX, '').trim()

const sameBase = (a: Pick<FinEntry, 'description'>, b: Pick<FinEntry, 'description'>) =>
  baseDescription(a.description).toLocaleLowerCase('pt-BR') ===
  baseDescription(b.description).toLocaleLowerCase('pt-BR')

const sameSeries = (a: FinEntry, b: FinEntry) =>
  a.kind === b.kind && a.account_id === b.account_id && sameBase(a, b)

export const clampCount = (n: number) => Math.max(1, Math.min(MAX_PROJECTION, Math.trunc(n) || 1))
const clampEvery = (n: number) => Math.max(1, Math.min(120, Math.trunc(n) || 1))

/** Cópia de um lançamento para outra data, sem o que é do original (nota fiscal, origem automática, texto do banco). */
function copyOf(
  entry: FinEntry,
  date: string,
  numbering: { description: string; no: number; total: number } | null,
): EntryInput {
  return {
    kind: entry.kind,
    description: numbering?.description ?? entry.description,
    amount_cents: entry.amount_cents,
    entry_date: date,
    status: entry.kind === 'entrada' ? 'a_receber' : 'programado',
    category_id: entry.category_id,
    account_id: entry.account_id,
    payment_method: entry.payment_method,
    installment_no: numbering?.no ?? null,
    installments_total: numbering?.total ?? null,
    invoice_issued: null,
    personal: entry.personal,
    notes: entry.notes,
    source_kind: null,
    source_ref: null,
    batch_id: null,
    bank_description: null,
    // "Contrato novo" não se repete: parcelas saem como parcela (o sistema reconhece), as demais ficam no automático.
    contract_role:
      !numbering && entry.contract_role && entry.contract_role !== 'novo' ? entry.contract_role : null,
    cost_nature: entry.cost_nature ?? null,
    cost_fixed_bps: entry.cost_fixed_bps ?? null,
  }
}

/** Os campos de um lançamento que a tela grava (o banco devolve mais colunas, como created_at, que não voltam). */
function inputOf(e: FinEntry, description: string, total: number): EntryInput {
  return {
    id: e.id,
    kind: e.kind,
    description,
    amount_cents: e.amount_cents,
    entry_date: e.entry_date,
    status: e.status,
    category_id: e.category_id,
    account_id: e.account_id,
    payment_method: e.payment_method,
    installment_no: e.installment_no,
    installments_total: total,
    invoice_issued: e.invoice_issued,
    personal: e.personal,
    notes: e.notes,
    source_kind: e.source_kind,
    source_ref: e.source_ref,
    batch_id: e.batch_id ?? null,
    bank_description: e.bank_description ?? null,
    contract_role: e.contract_role ?? null,
    cost_nature: e.cost_nature ?? null,
    cost_fixed_bps: e.cost_fixed_bps ?? null,
  }
}

// ---------------------------------------------------------------- projetar

export type ProjectionOptions = {
  /** Intervalo entre as cópias, em meses. */
  everyMonths: number
  /** Quantas cópias novas criar (sem contar o lançamento de origem). */
  count: number
}

export type ProjectionPlan = {
  /** Cópias a criar. */
  rows: EntryInput[]
  /** Cópias que já existem no mesmo mês (mesmo tipo, conta e descrição) e por isso não são criadas de novo. */
  skipped: EntryInput[]
}

/** Datas das cópias: sempre contadas a partir da data de origem, para o dia 31 não "escorregar" depois de fevereiro. */
export function projectionDates(
  entry: Pick<FinEntry, 'entry_date'>,
  opts: Pick<ProjectionOptions, 'everyMonths' | 'count'>,
) {
  return Array.from({ length: clampCount(opts.count) }, (_, i) =>
    addMonthsToDate(entry.entry_date, clampEvery(opts.everyMonths) * (i + 1)),
  )
}

export function planProjection(
  entry: FinEntry,
  existing: FinEntry[],
  opts: ProjectionOptions,
): ProjectionPlan {
  const taken = new Set(
    existing.filter((e) => e.id !== entry.id && sameSeries(e, entry)).map((e) => ymOf(e.entry_date)),
  )
  const rows: EntryInput[] = []
  const skipped: EntryInput[] = []
  for (const date of projectionDates(entry, opts)) {
    const row = copyOf(entry, date, null)
    if (taken.has(ymOf(date))) skipped.push(row)
    else {
      taken.add(ymOf(date))
      rows.push(row)
    }
  }
  return { rows, skipped }
}

// ---------------------------------------------------------------- parcelar

export type InstallmentEdit = { no: number; total: number }

export type InstallmentPlan = {
  /** Mensagem pronta quando não dá para aplicar (ex.: já existe a parcela 3 desta série). */
  error: string | null
  /** Descrição do lançamento editado, já com "(n/total)". */
  description: string
  /** Parcelas que faltam à frente. */
  create: EntryInput[]
  /** Parcelas irmãs que só mudam de nome/total. */
  update: EntryInput[]
  /** Parcelas além do novo total que ainda estão em aberto: são apagadas. */
  remove: FinEntry[]
  /** Parcelas além do novo total que já foram recebidas/pagas: ficam como estão. */
  kept: FinEntry[]
}

export function validInstallments(no: number, total: number) {
  return (
    Number.isInteger(no) &&
    Number.isInteger(total) &&
    total >= 2 &&
    total <= MAX_PROJECTION &&
    no >= 1 &&
    no <= total
  )
}

/**
 * Plano para dizer que `entry` é a parcela `edit.no` de `edit.total`.
 * A série é o conjunto de lançamentos do mesmo tipo e conta, com a mesma descrição (sem o "(n/total)"), que já eram
 * parcelas do total antigo ou do novo. Parcelas anteriores à atual não são criadas (já aconteceram, ou não importam).
 */
export function planInstallments(
  entry: FinEntry,
  existing: FinEntry[],
  edit: InstallmentEdit,
): InstallmentPlan {
  const base = baseDescription(entry.description)
  const label = (no: number) => `${base} (${no}/${edit.total})`
  const plan: InstallmentPlan = {
    error: null,
    description: label(edit.no),
    create: [],
    update: [],
    remove: [],
    kept: [],
  }
  if (!validInstallments(edit.no, edit.total)) {
    plan.error = 'Use pelo menos 2 parcelas, e a parcela atual entre 1 e o total.'
    return plan
  }
  const totals = new Set([edit.total, entry.installments_total].filter((t): t is number => t != null))
  const siblings = existing.filter(
    (e) =>
      e.id !== entry.id &&
      sameSeries(e, entry) &&
      e.installment_no != null &&
      e.installments_total != null &&
      totals.has(e.installments_total),
  )
  const clash = siblings.find((e) => e.installment_no === edit.no)
  if (clash) {
    plan.error = `Já existe a parcela ${edit.no} desta série (${clash.entry_date.split('-').reverse().join('/')}). Escolha outro número ou ajuste aquela.`
    return plan
  }
  const byNo = new Map(siblings.map((e) => [e.installment_no!, e]))
  for (const s of siblings) {
    if (s.installment_no! > edit.total) (isDone(s.status) ? plan.kept : plan.remove).push(s)
    else if (s.installments_total !== edit.total || s.description !== label(s.installment_no!))
      plan.update.push(inputOf(s, label(s.installment_no!), edit.total))
  }
  for (let no = edit.no + 1; no <= edit.total; no++) {
    if (byNo.has(no)) continue
    plan.create.push(
      copyOf(entry, addMonthsToDate(entry.entry_date, no - edit.no), {
        description: label(no),
        no,
        total: edit.total,
      }),
    )
  }
  return plan
}
