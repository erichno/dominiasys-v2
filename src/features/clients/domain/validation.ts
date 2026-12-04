import { CLIENT_KINDS, CLIENT_STAGES, type ClientDraft, type ContactDraft } from './client'
import { isValidCnpj, isValidCpf, onlyDigits } from './document'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const STATES = new Set(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '),
)

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

function text(value: string, label: string, max: number, required = false): Result<string> {
  const trimmed = value.trim()
  if (required && trimmed === '') return err(appError('required', `Informe ${label}.`))
  if (trimmed.length > max)
    return err(appError('too-long', `${capitalize(label)} aceita até ${max} caracteres.`))
  return ok(trimmed)
}

function parseEmail(value: string): Result<string> {
  const trimmed = value.trim().toLowerCase()
  if (trimmed !== '' && !EMAIL.test(trimmed)) return err(appError('email-invalid', 'E-mail inválido.'))
  return ok(trimmed)
}

function parseDocument(value: string): Result<string> {
  const digits = onlyDigits(value)
  if (digits === '') return ok('')
  if (digits.length === 11 && isValidCpf(digits)) return ok(digits)
  if (digits.length === 14 && isValidCnpj(digits)) return ok(digits)
  return err(appError('document-invalid', 'CPF ou CNPJ inválido. Confira os números.'))
}

/** Aceita "acme.com" e completa com https://. Só http(s) é permitido. */
function parseWebsite(value: string): Result<string> {
  const trimmed = value.trim()
  if (trimmed === '') return ok('')
  const url = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  return /^https?:\/\/[^\s]+$/i.test(url)
    ? ok(url)
    : err(appError('website-invalid', 'O site precisa começar com http:// ou https://.'))
}

function parseState(value: string): Result<string> {
  const upper = value.trim().toUpperCase()
  if (upper !== '' && !STATES.has(upper)) return err(appError('state-invalid', 'UF inválida (ex.: SP).'))
  return ok(upper)
}

/** Valida e normaliza o formulário do cliente (devolve o primeiro problema encontrado). */
export function parseClientDraft(draft: ClientDraft): Result<ClientDraft> {
  const name = text(draft.name, 'o nome do cliente', 120, true)
  if (!name.ok) return name
  const doc = parseDocument(draft.document)
  if (!doc.ok) return doc
  const mail = parseEmail(draft.email)
  if (!mail.ok) return mail
  const phone = text(draft.phone, 'o telefone', 30)
  if (!phone.ok) return phone
  const site = parseWebsite(draft.website)
  if (!site.ok) return site
  const segment = text(draft.segment, 'o segmento', 80)
  if (!segment.ok) return segment
  const city = text(draft.city, 'a cidade', 80)
  if (!city.ok) return city
  const uf = parseState(draft.state)
  if (!uf.ok) return uf
  const notes = text(draft.notes, 'as observações', 5000)
  if (!notes.ok) return notes
  if (!CLIENT_KINDS.includes(draft.kind)) return err(appError('kind-invalid', 'Tipo de cliente inválido.'))
  if (!CLIENT_STAGES.includes(draft.stage)) return err(appError('stage-invalid', 'Situação inválida.'))
  return ok({
    kind: draft.kind,
    name: name.value,
    document: doc.value,
    email: mail.value,
    phone: phone.value,
    website: site.value,
    segment: segment.value,
    stage: draft.stage,
    city: city.value,
    state: uf.value,
    notes: notes.value,
  })
}

export function parseContactDraft(draft: ContactDraft): Result<ContactDraft> {
  const name = text(draft.name, 'o nome do contato', 120, true)
  if (!name.ok) return name
  const role = text(draft.role, 'o cargo', 80)
  if (!role.ok) return role
  const mail = parseEmail(draft.email)
  if (!mail.ok) return mail
  const phone = text(draft.phone, 'o telefone', 30)
  if (!phone.ok) return phone
  return ok({
    name: name.value,
    role: role.value,
    email: mail.value,
    phone: phone.value,
    primary: draft.primary,
  })
}
