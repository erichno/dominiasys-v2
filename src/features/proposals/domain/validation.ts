import { itemTotalCents, proposalTotals } from './pricing'
import type { ProposalDraft, ProposalItem, ProposalStep } from './proposal'
import {
  BILLINGS,
  BUSINESS_LINES,
  MAX_ITEM_DESCRIPTION,
  MAX_STEP_DESCRIPTION,
  MAX_STEPS_PER_ITEM,
} from './proposal'
import type { ProposalTemplateDraft } from './template'
import { unknownVariables } from './variables'
import { parseMoneyToCents } from '@/shared/kernel/money'
import { pendingPlaceholders } from '@/shared/kernel/template'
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

function parseStep(step: ProposalStep, position: number, stepPosition: number): Result<ProposalStep> {
  const where = `Item ${position}, etapa ${stepPosition}`
  const title = text(step.title, `o nome da etapa ${stepPosition} do item ${position}`, 160, true)
  if (!title.ok) return title
  const description = text(
    step.description,
    `a explicação da etapa ${stepPosition} do item ${position}`,
    MAX_STEP_DESCRIPTION,
  )
  if (!description.ok) return description
  if (!BILLINGS.includes(step.billing)) return err(appError('item-invalid', `${where}: cobrança inválida.`))
  if (!Number.isFinite(step.quantity) || step.quantity <= 0 || step.quantity > 100000)
    return err(appError('quantity-invalid', `${where}: a quantidade precisa ser maior que zero.`))
  if (!Number.isInteger(step.unitCents) || step.unitCents < 0 || step.unitCents > MAX_CENTS)
    return err(appError('price-invalid', `${where}: valor unitário inválido.`))
  return ok({
    title: title.value,
    description: description.value,
    billing: step.billing,
    quantity: Math.round(step.quantity * 100) / 100,
    unitCents: step.unitCents,
  })
}

export function parseItem(item: ProposalItem, position: number): Result<ProposalItem> {
  const where = `Item ${position}`
  const title = text(item.title, `o nome do item ${position}`, 160, true)
  if (!title.ok) return title
  const description = text(item.description, `a descrição do item ${position}`, MAX_ITEM_DESCRIPTION)
  if (!description.ok) return description
  if (!BUSINESS_LINES.includes(item.line) || !BILLINGS.includes(item.billing))
    return err(appError('item-invalid', `${where}: linha ou cobrança inválida.`))
  if (item.steps.length > MAX_STEPS_PER_ITEM)
    return err(
      appError('too-many-steps', `${where}: use até ${MAX_STEPS_PER_ITEM} etapas (agrupe as menores).`),
    )
  const steps: ProposalStep[] = []
  for (const [index, step] of item.steps.entries()) {
    const parsed = parseStep(step, position, index + 1)
    if (!parsed.ok) return parsed
    steps.push(parsed.value)
  }
  // Com etapas, o valor vem delas: cobrança, quantidade e valor do próprio item não valem.
  if (steps.length > 0)
    return ok({
      line: item.line,
      billing: 'unico',
      title: title.value,
      description: description.value,
      quantity: 1,
      unitCents: 0,
      alternative: item.alternative === true,
      steps,
    })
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
    alternative: item.alternative === true,
    steps: [],
  })
}

/** Valida e normaliza a proposta (cabeçalho e itens). Devolve o primeiro problema encontrado. */
export function parseProposalDraft(draft: ProposalDraft): Result<ProposalDraft> {
  if (draft.clientId === '') return err(appError('client-required', 'Escolha o cliente da proposta.'))
  const title = text(draft.title, 'o título da proposta', 140, true)
  if (!title.ok) return title
  const summary = text(draft.summary, 'o resumo', 5000)
  if (!summary.ok) return summary
  const body = text(draft.body, 'o texto da proposta', 100000)
  if (!body.ok) return body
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
    body: body.value,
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
  const pending = pendingPlaceholders(`${draft.summary}\n${draft.body}`)
  if (pending.length > 0)
    return err(
      appError(
        'pending-fields',
        `Ainda há campos para preencher no texto: ${pending.slice(0, 3).join(', ')}${pending.length > 3 ? '…' : ''}`,
      ),
    )
  return ok(undefined)
}

/** Texto digitado nos campos de uma etapa → etapa do domínio. */
export interface StepFormInput {
  billing: ProposalStep['billing']
  title: string
  description: string
  quantity: string
  unitPrice: string
}

/** Texto digitado nos campos do item → item do domínio (quantidade "1,5" e valor "1.500,00"). */
export function itemFromInput(input: {
  line: ProposalItem['line']
  billing: ProposalItem['billing']
  title: string
  description: string
  quantity: string
  unitPrice: string
  alternative?: boolean
  steps?: readonly StepFormInput[]
}): Result<ProposalItem> {
  const steps: ProposalStep[] = []
  for (const [index, step] of (input.steps ?? []).entries()) {
    const unitCents = parseMoneyToCents(step.unitPrice)
    if (unitCents === null)
      return err(appError('price-invalid', `Etapa ${index + 1}: valor unitário inválido.`))
    steps.push({
      billing: step.billing,
      title: step.title,
      description: step.description,
      quantity: Number(step.quantity.trim().replace(',', '.')),
      unitCents,
    })
  }
  const quantity = Number(input.quantity.trim().replace(',', '.'))
  // Com etapas o valor do próprio item não conta; não reclama de um campo que a tela esconde.
  const unitCents = steps.length > 0 ? 0 : parseMoneyToCents(input.unitPrice)
  if (unitCents === null) return err(appError('price-invalid', 'Valor unitário inválido.'))
  return ok({
    line: input.line,
    billing: input.billing,
    title: input.title,
    description: input.description,
    quantity: steps.length > 0 ? 1 : quantity,
    unitCents,
    alternative: input.alternative === true,
    steps,
  })
}

export function parseTemplateDraft(draft: ProposalTemplateDraft): Result<ProposalTemplateDraft> {
  const name = text(draft.name, 'o nome do modelo', 120, true)
  if (!name.ok) return name
  const description = text(draft.description, 'a descrição', 500)
  if (!description.ok) return description
  const body = text(draft.body, 'o texto do modelo', 100000, true)
  if (!body.ok) return body
  const unknown = unknownVariables(body.value)
  if (unknown.length > 0)
    return err(
      appError(
        'unknown-variable',
        `Variável desconhecida no texto: ${unknown.map((key) => `{{${key}}}`).join(', ')}.`,
      ),
    )
  return ok({ name: name.value, description: description.value, body: body.value, active: draft.active })
}
