import { CLIENT_KINDS, CLIENT_STAGES, type ClientDraft, type ContactDraft } from './client'
import { parseCpf, parseDocument, parseEmail, parseState, parseZip, text } from '@/shared/kernel/fields'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** Aceita "acme.com" e completa com https://. Só http(s) é permitido. */
function parseWebsite(value: string): Result<string> {
  const trimmed = value.trim()
  if (trimmed === '') return ok('')
  const url = /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`
  return /^https?:\/\/[^\s]+$/i.test(url)
    ? ok(url)
    : err(appError('website-invalid', 'O site precisa começar com http:// ou https://.'))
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
  const street = text(draft.street, 'o logradouro', 120)
  if (!street.ok) return street
  const streetNumber = text(draft.streetNumber, 'o número', 20)
  if (!streetNumber.ok) return streetNumber
  const complement = text(draft.complement, 'o complemento', 80)
  if (!complement.ok) return complement
  const district = text(draft.district, 'o bairro', 80)
  if (!district.ok) return district
  const zip = parseZip(draft.zip)
  if (!zip.ok) return zip
  const repName = text(draft.repName, 'o nome do representante', 120)
  if (!repName.ok) return repName
  const repDocument = parseCpf(draft.repDocument, 'CPF do representante')
  if (!repDocument.ok) return repDocument
  const repRole = text(draft.repRole, 'o cargo do representante', 80)
  if (!repRole.ok) return repRole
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
    street: street.value,
    streetNumber: streetNumber.value,
    complement: complement.value,
    district: district.value,
    zip: zip.value,
    repName: repName.value,
    repDocument: repDocument.value,
    repRole: repRole.value,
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
