import type { CompanyProfile } from './company'
import { parseCnpj, parseCpf, parseEmail, parseState, parseZip, text } from '@/shared/kernel/fields'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** Valida e normaliza os dados da empresa (devolve o primeiro problema encontrado). */
export function parseCompanyProfile(draft: CompanyProfile): Result<CompanyProfile> {
  const legalName = text(draft.legalName, 'a razão social', 160)
  if (!legalName.ok) return legalName
  const document = parseCnpj(draft.document)
  if (!document.ok) return document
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
  const phone = text(draft.phone, 'o telefone', 30)
  if (!phone.ok) return phone
  const email = parseEmail(draft.email)
  if (!email.ok) return email
  const repName = text(draft.repName, 'o nome do representante', 120)
  if (!repName.ok) return repName
  const repDocument = parseCpf(draft.repDocument, 'CPF do representante')
  if (!repDocument.ok) return repDocument
  const repRole = text(draft.repRole, 'o cargo do representante', 80)
  if (!repRole.ok) return repRole
  const pixKey = text(draft.pixKey, 'a chave PIX', 120)
  if (!pixKey.ok) return pixKey
  const bank = text(draft.bank, 'o banco', 80)
  if (!bank.ok) return bank
  const beneficiary = text(draft.beneficiary, 'o favorecido', 160)
  if (!beneficiary.ok) return beneficiary
  const municipalRegistration = text(draft.municipalRegistration, 'a inscrição municipal', 30)
  if (!municipalRegistration.ok) return municipalRegistration
  const cnae = draft.cnae.replace(/\D/g, '')
  if (cnae && cnae.length !== 7)
    return err(appError('cnae-invalid', 'O CNAE tem 7 dígitos (ex.: 6204-0/00).'))
  const serviceCode = text(draft.serviceCode, 'o código do serviço', 10)
  if (!serviceCode.ok) return serviceCode
  const serviceDescription = text(draft.serviceDescription, 'a descrição do serviço', 160)
  if (!serviceDescription.ok) return serviceDescription
  return ok({
    legalName: legalName.value,
    document: document.value,
    street: street.value,
    streetNumber: streetNumber.value,
    complement: complement.value,
    district: district.value,
    zip: zip.value,
    city: city.value,
    state: state.value,
    phone: phone.value,
    email: email.value,
    repName: repName.value,
    repDocument: repDocument.value,
    repRole: repRole.value,
    pixKey: pixKey.value,
    bank: bank.value,
    beneficiary: beneficiary.value,
    municipalRegistration: municipalRegistration.value,
    cnae,
    serviceCode: serviceCode.value,
    serviceDescription: serviceDescription.value,
  })
}
