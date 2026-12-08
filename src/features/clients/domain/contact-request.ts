import { parseEmail, text } from '@/shared/kernel/fields'
import { ok, type Result } from '@/shared/kernel/result'

/** Linhas de negócio que a pessoa pode escolher ao pedir contato (o servidor aceita só estas). */
export const CONTACT_INTERESTS = ['Consulting', 'Solutions', 'Academy', 'Ainda não sei'] as const
export type ContactInterest = (typeof CONTACT_INTERESTS)[number]

/** Pedido de contato feito pelo visitante da página principal (sem login). */
export interface ContactRequestDraft {
  readonly name: string
  readonly company: string
  readonly email: string
  readonly phone: string
  /** Vazio = não escolheu. */
  readonly interest: ContactInterest | ''
  readonly message: string
}

export const EMPTY_CONTACT_REQUEST: ContactRequestDraft = {
  name: '',
  company: '',
  email: '',
  phone: '',
  interest: '',
  message: '',
}

/** Confere o pedido antes de enviar (o servidor confere de novo). Nome, e-mail e mensagem são obrigatórios. */
export function parseContactRequest(draft: ContactRequestDraft): Result<ContactRequestDraft> {
  const name = text(draft.name, 'seu nome', 120, true)
  if (!name.ok) return name
  const email = parseEmail(draft.email, { required: true })
  if (!email.ok) return email
  const company = text(draft.company, 'a empresa', 120)
  if (!company.ok) return company
  const phone = text(draft.phone, 'o telefone', 30)
  if (!phone.ok) return phone
  const message = text(draft.message, 'o que você quer transformar', 2000, true)
  if (!message.ok) return message
  const interest = (CONTACT_INTERESTS as readonly string[]).includes(draft.interest) ? draft.interest : ''
  return ok({
    name: name.value,
    company: company.value,
    email: email.value,
    phone: phone.value,
    interest: interest as ContactInterest | '',
    message: message.value,
  })
}
