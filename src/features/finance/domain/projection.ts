// Projeção: copia um lançamento que já existe para os meses (ou anos) seguintes.
// Três usos típicos: contrato fechado em 5x com a 1ª parcela recebida (projeta as 4 seguintes, numeradas), conta fixa
// (luz de dezembro projetada nos 12 meses seguintes) e renovação anual (projetada só para o mesmo mês do ano que vem).
import { addMonthsToDate, ymOf, type EntryInput, type FinEntry } from './finance'

export const MAX_PROJECTION = 60

export const PROJECTION_STEPS = [
  { months: 1, label: 'Todo mês' },
  { months: 2, label: 'A cada 2 meses' },
  { months: 3, label: 'A cada trimestre' },
  { months: 6, label: 'A cada semestre' },
  { months: 12, label: 'Todo ano' },
] as const

export type ProjectionOptions = {
  /** Intervalo entre as cópias, em meses. */
  everyMonths: number
  /** Quantas cópias novas criar (sem contar o lançamento de origem). */
  count: number
  /** Numera como parcelas (2/5, 3/5…); a origem vira a parcela atual. */
  numbered: boolean
}

export type ProjectionPlan = {
  /** Cópias a criar. */
  rows: EntryInput[]
  /** Cópias que já existem no mesmo mês (mesmo tipo, conta e descrição) e por isso não são criadas de novo. */
  skipped: EntryInput[]
  /** Lançamento de origem com a numeração nova (só quando `numbered` e ela mudou). */
  renumbered: EntryInput | null
}

const SUFFIX = /\s*\(\d+\/\d+\)\s*$/
/** Descrição sem o "(2/5)" do final. */
export const baseDescription = (description: string) => description.replace(SUFFIX, '').trim()

const sameKey = (e: Pick<FinEntry, 'kind' | 'account_id' | 'description'>) =>
  `${e.kind}|${e.account_id}|${baseDescription(e.description).toLocaleLowerCase('pt-BR')}`

export const clampCount = (n: number) => Math.max(1, Math.min(MAX_PROJECTION, Math.trunc(n) || 1))

/** Sugestão de quantidade: as parcelas que faltam, se o lançamento já é parcela; senão, um ano de repetições. */
export function defaultProjectionCount(
  entry: Pick<FinEntry, 'installment_no' | 'installments_total'>,
  everyMonths: number,
) {
  if (entry.installments_total && entry.installments_total > (entry.installment_no ?? 1))
    return entry.installments_total - (entry.installment_no ?? 1)
  return Math.max(1, Math.round(12 / everyMonths))
}

/** Datas das cópias: sempre contadas a partir da data de origem, para o dia 31 não "escorregar" depois de fevereiro. */
export function projectionDates(
  entry: Pick<FinEntry, 'entry_date'>,
  opts: Pick<ProjectionOptions, 'everyMonths' | 'count'>,
) {
  return Array.from({ length: clampCount(opts.count) }, (_, i) =>
    addMonthsToDate(entry.entry_date, opts.everyMonths * (i + 1)),
  )
}

export function planProjection(
  entry: FinEntry,
  existing: FinEntry[],
  opts: ProjectionOptions,
): ProjectionPlan {
  const count = clampCount(opts.count)
  const every = Math.max(1, Math.trunc(opts.everyMonths) || 1)
  const base = baseDescription(entry.description)
  const current = entry.installment_no ?? 1
  const total = opts.numbered ? Math.max(entry.installments_total ?? 0, current + count) : null
  const taken = new Set(
    existing.filter((e) => e.id !== entry.id).map((e) => `${sameKey(e)}|${ymOf(e.entry_date)}`),
  )

  const rows: EntryInput[] = []
  const skipped: EntryInput[] = []
  projectionDates(entry, { everyMonths: every, count }).forEach((date, i) => {
    const no = current + i + 1
    const row: EntryInput = {
      kind: entry.kind,
      description: total ? `${base} (${no}/${total})` : entry.description,
      amount_cents: entry.amount_cents,
      entry_date: date,
      status: entry.kind === 'entrada' ? 'a_receber' : 'programado',
      category_id: entry.category_id,
      account_id: entry.account_id,
      payment_method: entry.payment_method,
      installment_no: total ? no : null,
      installments_total: total,
      // A nota fiscal desta cópia ainda não existe; o que veio do banco/sistema não se repete.
      invoice_issued: null,
      personal: entry.personal,
      notes: entry.notes,
      source_kind: null,
      source_ref: null,
      batch_id: null,
      bank_description: null,
      // "Contrato novo" não se repete: parcelas já saem como parcela, as demais ficam no automático.
      contract_role:
        !total && entry.contract_role && entry.contract_role !== 'novo' ? entry.contract_role : null,
      cost_nature: entry.cost_nature ?? null,
      cost_fixed_bps: entry.cost_fixed_bps ?? null,
    }
    const key = `${sameKey(row)}|${ymOf(date)}`
    if (taken.has(key)) skipped.push(row)
    else {
      taken.add(key)
      rows.push(row)
    }
  })

  const renumbered =
    total && (entry.installments_total !== total || entry.installment_no == null)
      ? {
          ...entry,
          description: `${base} (${current}/${total})`,
          installment_no: current,
          installments_total: total,
        }
      : null
  return { rows, skipped, renumbered }
}
