/** Regras de campos de cadastro (texto, e-mail, UF, CEP, CPF/CNPJ), compartilhadas por clientes, empresa e ficha. */
import { isValidCnpj, isValidCpf, onlyDigits } from './document'
import { appError, err, ok, type Result } from './result'

const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/
const EMAIL_MAX = 254

/** Formato de e-mail aceito em todo o app (já aparado e em minúsculas). */
export const isEmail = (email: string) => email.length <= EMAIL_MAX && EMAIL.test(email)
export const STATES = new Set(
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' '),
)

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`

/** Texto aparado, com tamanho máximo; `required` recusa vazio. `label` entra na mensagem ("Informe o nome"). */
export function text(value: string, label: string, max: number, required = false): Result<string> {
  const trimmed = value.trim()
  if (required && trimmed === '') return err(appError('required', `Informe ${label}.`))
  if (trimmed.length > max)
    return err(appError('too-long', `${capitalize(label)} aceita até ${max} caracteres.`))
  return ok(trimmed)
}

export function parseEmail(value: string, { required = false } = {}): Result<string> {
  const trimmed = value.trim().toLowerCase()
  if (required && trimmed === '') return err(appError('required', 'Informe o e-mail.'))
  if (trimmed !== '' && !isEmail(trimmed)) return err(appError('email-invalid', 'E-mail inválido.'))
  return ok(trimmed)
}

/** CPF ou CNPJ (só dígitos na saída); vazio é aceito, a não ser com `required`. */
export function parseDocument(value: string, { required = false } = {}): Result<string> {
  const digits = onlyDigits(value)
  if (digits === '') return required ? err(appError('required', 'Informe o CNPJ ou o CPF.')) : ok('')
  if (digits.length === 11 && isValidCpf(digits)) return ok(digits)
  if (digits.length === 14 && isValidCnpj(digits)) return ok(digits)
  return err(appError('document-invalid', 'CPF ou CNPJ inválido. Confira os números.'))
}

export function parseCnpj(value: string): Result<string> {
  const digits = onlyDigits(value)
  if (digits === '') return ok('')
  return digits.length === 14 && isValidCnpj(digits)
    ? ok(digits)
    : err(appError('document-invalid', 'CNPJ inválido. Confira os números.'))
}

export function parseCpf(value: string, label = 'CPF'): Result<string> {
  const digits = onlyDigits(value)
  if (digits === '') return ok('')
  return isValidCpf(digits)
    ? ok(digits)
    : err(appError('cpf-invalid', `${label} inválido. Confira os números.`))
}

export function parseState(value: string): Result<string> {
  const upper = value.trim().toUpperCase()
  if (upper !== '' && !STATES.has(upper)) return err(appError('state-invalid', 'UF inválida (ex.: SP).'))
  return ok(upper)
}

export function parseZip(value: string): Result<string> {
  const digits = onlyDigits(value)
  if (digits !== '' && digits.length !== 8) return err(appError('zip-invalid', 'CEP inválido (8 números).'))
  return ok(digits)
}
