import { itemTotalCents, proposalTotals, type ProposalTotals } from '../domain/pricing'
import type { Billing, BusinessLine, ProposalDraft } from '../domain/proposal'
import { itemFromInput } from '../domain/validation'
import { centsToInput, parseMoneyToCents } from '@/shared/kernel/money'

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
}

let nextKey = 1
const newKey = () => nextKey++

export const blankItem = (): ItemInput => ({
  key: newKey(),
  line: 'solutions',
  billing: 'unico',
  title: '',
  description: '',
  quantity: '1',
  unitPrice: '',
  alternative: false,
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
  }))

/** Itens já em tipos do domínio; linha ainda inválida fica de fora (a validação é ao salvar). */
function parsedItems(rows: readonly ItemInput[]) {
  return rows.flatMap((row) => {
    const parsed = itemFromInput(row)
    return parsed.ok && Number.isFinite(parsed.value.quantity) ? [parsed.value] : []
  })
}

/** Total da linha para mostrar na tela; valor ainda inválido conta como 0. */
export function rowTotal(row: ItemInput): number {
  const [item] = parsedItems([row])
  return item ? itemTotalCents(item) : 0
}

/** Totais da tela; desconto ainda inválido conta como 0. */
export function totalsOf(rows: readonly ItemInput[], discount: string): ProposalTotals {
  return proposalTotals(parsedItems(rows), parseMoneyToCents(discount) ?? 0)
}
