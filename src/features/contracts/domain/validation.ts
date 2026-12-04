import type { ContractDraft, ContractTemplateDraft } from './contract'
import { pendingPlaceholders, unknownVariables } from './variables'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** O banco guarda valores em integer: até R$ 20 milhões. */
const MAX_CENTS = 2_000_000_000
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

function text(value: string, label: string, max: number, required = false): Result<string> {
  const trimmed = value.trim()
  if (required && trimmed === '') return err(appError('required', `Informe ${label}.`))
  if (trimmed.length > max)
    return err(appError('too-long', `${capitalize(label)} aceita até ${max} caracteres.`))
  return ok(trimmed)
}

function isRealDate(value: string): boolean {
  const match = ISO_DATE.exec(value)
  if (!match) return false
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])]
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

const validCents = (value: number) => Number.isInteger(value) && value >= 0 && value <= MAX_CENTS

export function parseContractDraft(draft: ContractDraft): Result<ContractDraft> {
  if (draft.clientId === '') return err(appError('client-required', 'Escolha o cliente do contrato.'))
  const title = text(draft.title, 'o título do contrato', 160, true)
  if (!title.ok) return title
  const body = text(draft.body, 'o texto do contrato', 200000, true)
  if (!body.ok) return body
  if (!validCents(draft.valueCents) || !validCents(draft.monthlyCents))
    return err(appError('value-invalid', 'Os valores do contrato precisam ser positivos.'))
  for (const date of [draft.startsOn, draft.endsOn])
    if (date !== '' && !isRealDate(date)) return err(appError('date-invalid', 'Informe datas válidas.'))
  if (draft.startsOn !== '' && draft.endsOn !== '' && draft.endsOn < draft.startsOn)
    return err(appError('period-invalid', 'O fim da vigência não pode ser antes do início.'))
  return ok({ ...draft, title: title.value, body: body.value })
}

export function parseTemplateDraft(draft: ContractTemplateDraft): Result<ContractTemplateDraft> {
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

/** Contrato só vai para assinatura sem pendências `[preencher: …]` no texto. */
export function checkSendable(body: string): Result<void> {
  const pending = pendingPlaceholders(body)
  if (pending.length > 0)
    return err(
      appError(
        'pending-fields',
        `Ainda há campos para preencher no texto: ${pending.slice(0, 3).join(', ')}${pending.length > 3 ? '…' : ''}`,
      ),
    )
  return ok(undefined)
}

export function parseSignature(input: {
  signedBy: string
  signedOn: string
}): Result<{ signedBy: string; signedOn: string }> {
  const signedBy = text(input.signedBy, 'quem assinou', 120, true)
  if (!signedBy.ok) return signedBy
  if (input.signedOn !== '' && !isRealDate(input.signedOn))
    return err(appError('date-invalid', 'Informe uma data de assinatura válida.'))
  return ok({ signedBy: signedBy.value, signedOn: input.signedOn })
}

export function parseCancelReason(reason: string): Result<string> {
  return text(reason, 'o motivo do cancelamento', 1000, true)
}
