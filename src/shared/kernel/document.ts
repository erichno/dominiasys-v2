/** CPF e CNPJ: só dígitos, conferência dos dígitos verificadores e máscara. */

export const onlyDigits = (value: string): string => value.replace(/\D/g, '')

const allEqual = (digits: string) => /^(\d)\1+$/.test(digits)

function checkDigit(digits: string, weights: readonly number[]): number {
  const sum = weights.reduce((total, weight, index) => total + Number(digits[index]) * weight, 0)
  const rest = sum % 11
  return rest < 2 ? 0 : 11 - rest
}

export function isValidCpf(digits: string): boolean {
  if (!/^\d{11}$/.test(digits) || allEqual(digits)) return false
  const first = checkDigit(digits, [10, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit(digits, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2])
  return first === Number(digits[9]) && second === Number(digits[10])
}

export function isValidCnpj(digits: string): boolean {
  if (!/^\d{14}$/.test(digits) || allEqual(digits)) return false
  const first = checkDigit(digits, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  const second = checkDigit(digits, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2])
  return first === Number(digits[12]) && second === Number(digits[13])
}

/** "11222333000181" → "11.222.333/0001-81"; CPF → "123.456.789-09"; outro tamanho volta como está. */
export function formatDocument(digits: string): string {
  if (digits.length === 14) return digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5')
  if (digits.length === 11) return digits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/, '$1.$2.$3-$4')
  return digits
}

/** CEP só dígitos → "12242-100"; outro tamanho volta como está. */
export const formatZip = (digits: string): string =>
  digits.length === 8 ? digits.replace(/^(\d{5})(\d{3})$/, '$1-$2') : digits
