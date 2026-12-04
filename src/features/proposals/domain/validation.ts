import { itemTotalCents, proposalTotals } from './pricing'
import type { ProposalDraft, ProposalItem } from './proposal'
import { BILLINGS, BUSINESS_LINES } from './proposal'
import { parseMoneyToCents } from '@/shared/kernel/money'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** O banco guarda valores em integer: até R$ 20 milhões por item e de desconto. */
const MAX_CENTS = 2_000_000_000

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

function text(value: string, label: string, max: number, required = false): Result<string> {
  const trimmed = value.trim()
  if (required && trimmed === '') return err(appError('required', `Informe ${label}.`))
  if (trimmed.length > max)
    return err(appError('too-long', `${capitalize(label)} aceita até ${max} caracteres.`))
  return ok(trimmed)
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
function isRealDate(value: string): boolean {
  const match = ISO_DATE.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function parseItem(item: ProposalItem, position: number): Result<ProposalItem> {
  const where = `Item ${position}`
  const title = text(item.title, `o nome do item ${position}`, 160, true)
  if (!title.ok) return title
  const description = text(item.description, `a descrição do item ${position}`, 2000)
  if (!description.ok) return description
  if (!BUSINESS_LINES.includes(item.line) || !BILLINGS.includes(item.billing))
    return err(appError('item-invalid', `${where}: linha ou cobrança inválida.`))
  if (!Number.isFinite(item.quantity) || item.quantity <= 0 || item.quantity > 100000)
    return err(appError('quantity-invalid', `${where}: a quantidade precisa ser maior que zero.`))
  if (!Number.isInteger(item.unitCents) || item.unitCents < 0 || item.unitCents > MAX_CENTS)
    return err(appError('price-invalid', `${where}: valor unitário inválido.`))
  return ok({
    line: item.line,
    billing: item.billing,
    title: title.value,
    description: description.value,
    quantity: Math.round(item.quantity * 100) / 100,
    unitCents: item.unitCents,
  })
}

/** Valida e normaliza a proposta (cabeçalho e itens). Devolve o primeiro problema encontrado. */
export function parseProposalDraft(draft: ProposalDraft): Result<ProposalDraft> {
  if (draft.clientId === '') return err(appError('client-required', 'Escolha o cliente da proposta.'))
  const title = text(draft.title, 'o título da proposta', 140, true)
  if (!title.ok) return title
  const summary = text(draft.summary, 'o resumo', 5000)
  if (!summary.ok) return summary
  const delivery = text(draft.deliveryNotes, 'o prazo de entrega', 1000)
  if (!delivery.ok) return delivery
  const payment = text(draft.paymentTerms, 'as condições de pagamento', 2000)
  if (!payment.ok) return payment
  if (draft.validUntil !== '' && !isRealDate(draft.validUntil))
    return err(appError('date-invalid', 'A validade precisa ser uma data válida.'))
  if (!Number.isInteger(draft.discountCents) || draft.discountCents < 0 || draft.discountCents > MAX_CENTS)
    return err(appError('discount-invalid', 'O desconto precisa ser um valor positivo.'))

  const items: ProposalItem[] = []
  for (const [index, item] of draft.items.entries()) {
    const parsed = parseItem(item, index + 1)
    if (!parsed.ok) return parsed
    items.push(parsed.value)
  }
  const totals = proposalTotals(items, 0)
  if (draft.discountCents > totals.upfrontCents)
    return err(appError('discount-too-big', 'O desconto não pode ser maior que o valor inicial da proposta.'))

  return ok({
    clientId: draft.clientId,
    title: title.value,
    summary: summary.value,
    deliveryNotes: delivery.value,
    paymentTerms: payment.value,
    validUntil: draft.validUntil,
    discountCents: draft.discountCents,
    items,
  })
}

/** O que falta para enviar (a proposta já precisa estar salva e válida). */
export function checkSendable(draft: ProposalDraft): Result<void> {
  if (draft.items.length === 0)
    return err(appError('no-items', 'Inclua ao menos um item antes de enviar a proposta.'))
  if (draft.items.every((item) => itemTotalCents(item) === 0))
    return err(appError('no-value', 'Informe o valor de pelo menos um item antes de enviar.'))
  return ok(undefined)
}

/** Texto digitado nos campos do item → item do domínio (quantidade "1,5" e valor "1.500,00"). */
export function itemFromInput(input: {
  line: ProposalItem['line']
  billing: ProposalItem['billing']
  title: string
  description: string
  quantity: string
  unitPrice: string
}): Result<ProposalItem> {
  const quantity = Number(input.quantity.trim().replace(',', '.'))
  const unitCents = parseMoneyToCents(input.unitPrice)
  if (unitCents === null) return err(appError('price-invalid', 'Valor unitário inválido.'))
  return ok({
    line: input.line,
    billing: input.billing,
    title: input.title,
    description: input.description,
    quantity,
    unitCents,
  })
}
