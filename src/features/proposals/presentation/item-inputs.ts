import { itemTotalCents, proposalTotals, type ProposalTotals } from '../domain/pricing'
import { EMPTY_ITEM, type Billing, type BusinessLine, type ProposalDraft } from '../domain/proposal'
import { investmentLabel } from './investment'
import { itemFromInput } from '../domain/validation'
import { centsToInput, parseMoneyToCents } from '@/shared/kernel/money'

/** Etapa no editor: tudo como texto digitado. */
export interface StepInput {
  key: number
  title: string
  description: string
  billing: Billing
  quantity: string
  unitPrice: string
}

/** Linha do editor: tudo como texto digitado; vira número só ao salvar. */
export interface ItemInput {
  key: number
  line: BusinessLine
  billing: Billing
  title: string
  description: string
  quantity: string
  unitPrice: string
  alternative: boolean
  steps: StepInput[]
}

let nextKey = 1
const newKey = () => nextKey++

export const blankStep = (): StepInput => ({
  key: newKey(),
  title: '',
  description: '',
  billing: 'hora',
  quantity: '1',
  unitPrice: '',
})

export const blankItem = (): ItemInput => ({
  key: newKey(),
  line: 'solutions',
  billing: 'unico',
  title: '',
  description: '',
  quantity: '1',
  unitPrice: '',
  alternative: false,
  steps: [],
})

/** Cópia do item (com as etapas) para criar uma variação parecida; só o nome muda. */
export const cloneItem = (row: ItemInput): ItemInput => ({
  ...row,
  key: newKey(),
  title: row.title.trim() === '' ? row.title : `${row.title} (cópia)`,
  steps: row.steps.map((step) => ({ ...step, key: newKey() })),
})

export const toInputs = (draft: ProposalDraft): ItemInput[] =>
  draft.items.map((item) => ({
    key: newKey(),
    line: item.line,
    billing: item.billing,
    title: item.title,
    description: item.description,
    quantity: String(item.quantity).replace('.', ','),
    unitPrice: centsToInput(item.unitCents),
    alternative: item.alternative,
    steps: item.steps.map((step) => ({
      key: newKey(),
      title: step.title,
      description: step.description,
      billing: step.billing,
      quantity: String(step.quantity).replace('.', ','),
      unitPrice: centsToInput(step.unitCents),
    })),
  }))

/** Itens já em tipos do domínio; linha ainda inválida fica de fora (a validação é ao salvar). */
function parsedItems(rows: readonly ItemInput[]) {
  return rows.flatMap((row) => {
    const parsed = itemFromInput(row)
    const valid =
      parsed.ok &&
      Number.isFinite(parsed.value.quantity) &&
      parsed.value.steps.every((step) => Number.isFinite(step.quantity))
    return valid ? [parsed.value] : []
  })
}

/** Total de uma etapa para mostrar na tela; valor ainda inválido conta como 0. */
export function stepRowTotal(step: StepInput): number {
  const quantity = Number(step.quantity.trim().replace(',', '.'))
  const unitCents = parseMoneyToCents(step.unitPrice)
  return unitCents !== null && Number.isFinite(quantity) ? Math.round(quantity * unitCents) : 0
}

/** Total da linha para mostrar na tela; valor ainda inválido conta como 0. */
export function rowTotal(row: ItemInput): number {
  const [item] = parsedItems([row])
  return item ? itemTotalCents(item) : 0
}

/** Valor da linha em texto ("R$ 10.000,00 + R$ 2.000,00/mês"); valor ainda inválido conta como 0. */
export function rowLabel(row: ItemInput): string {
  const [item] = parsedItems([row])
  return item ? investmentLabel(item) : investmentLabel({ ...EMPTY_ITEM, billing: row.billing })
}

/** Totais da tela; desconto ainda inválido conta como 0. */
export function totalsOf(rows: readonly ItemInput[], discount: string): ProposalTotals {
  return proposalTotals(parsedItems(rows), parseMoneyToCents(discount) ?? 0)
}
