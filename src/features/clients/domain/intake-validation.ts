import type { IntakeDraft } from './intake'
import { parseCpf, parseDocument, parseEmail, parseState, parseZip, text } from '@/shared/kernel/fields'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/**
 * Confere a ficha antes de enviar (o servidor confere de novo — esta é a conferência "amigável"). Empresa
 * precisa informar o representante legal, porque é ele quem assina o contrato.
 */
export function parseIntakeDraft(draft: IntakeDraft): Result<IntakeDraft> {
  const name = text(draft.name, draft.kind === 'empresa' ? 'a razão social' : 'o nome completo', 120, true)
  if (!name.ok) return name
  const document = parseDocument(draft.document, { required: true })
  if (!document.ok) return document
  const expected = draft.kind === 'empresa' ? 14 : 11
  if (document.value.length !== expected)
    return err(
      appError(
        'document-kind',
        draft.kind === 'empresa' ? 'Para empresa, informe o CNPJ.' : 'Para pessoa física, informe o CPF.',
      ),
    )
  const email = parseEmail(draft.email, { required: true })
  if (!email.ok) return email
  const phone = text(draft.phone, 'o telefone', 30)
  if (!phone.ok) return phone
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
  const city = text(draft.city, 'a cidade', 80)
  if (!city.ok) return city
  const state = parseState(draft.state)
  if (!state.ok) return state
  const repName = text(draft.repName, 'o nome do representante legal', 120, draft.kind === 'empresa')
  if (!repName.ok) return repName
  const repDocument = parseCpf(draft.repDocument, 'CPF do representante')
  if (!repDocument.ok) return repDocument
  if (draft.kind === 'empresa' && repDocument.value === '')
    return err(appError('required', 'Informe o CPF do representante legal.'))
  const repRole = text(draft.repRole, 'o cargo do representante', 80)
  if (!repRole.ok) return repRole
  const contactName = text(draft.contactName, 'o nome do contato', 120)
  if (!contactName.ok) return contactName
  const contactRole = text(draft.contactRole, 'o cargo do contato', 80)
  if (!contactRole.ok) return contactRole
  const contactEmail = parseEmail(draft.contactEmail)
  if (!contactEmail.ok) return contactEmail
  const contactPhone = text(draft.contactPhone, 'o telefone do contato', 30)
  if (!contactPhone.ok) return contactPhone
  const message = text(draft.message, 'o recado', 2000)
  if (!message.ok) return message
  return ok({
    kind: draft.kind,
    name: name.value,
    document: document.value,
    email: email.value,
    phone: phone.value,
    street: street.value,
    streetNumber: streetNumber.value,
    complement: complement.value,
    district: district.value,
    zip: zip.value,
    city: city.value,
    state: state.value,
    repName: repName.value,
    repDocument: repDocument.value,
    repRole: repRole.value,
    contactName: contactName.value,
    contactRole: contactRole.value,
    contactEmail: contactEmail.value,
    contactPhone: contactPhone.value,
    message: message.value,
  })
}
