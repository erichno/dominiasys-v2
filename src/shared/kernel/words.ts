/** Números e valores por extenso em português do Brasil ("24900" → "vinte e quatro mil e novecentos"). */

const UNITS = [
  'zero',
  'um',
  'dois',
  'três',
  'quatro',
  'cinco',
  'seis',
  'sete',
  'oito',
  'nove',
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
]
const TENS = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa']
const HUNDREDS = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
]

/** 1 a 999. */
function below1000(n: number): string {
  if (n === 100) return 'cem'
  const hundreds = Math.floor(n / 100)
  const rest = n % 100
  const parts: string[] = []
  if (hundreds > 0) parts.push(HUNDREDS[hundreds] ?? '')
  if (rest > 0) {
    if (rest < 20) parts.push(UNITS[rest] ?? '')
    else {
      const unit = rest % 10
      parts.push(
        unit === 0 ? (TENS[rest / 10] ?? '') : `${TENS[Math.floor(rest / 10)] ?? ''} e ${UNITS[unit] ?? ''}`,
      )
    }
  }
  return parts.join(' e ')
}

/** Une grupos ("mil" + "novecentos"): usa "e" quando o resto é menor que 100 ou centena exata. */
const join = (head: string, rest: number, tail: string) =>
  rest === 0 ? head : `${head}${rest < 100 || rest % 100 === 0 ? ' e ' : ' '}${tail}`

/** Inteiro de 0 a 999.999.999 por extenso. Fora disso (ou não inteiro), devolve o número em dígitos. */
export function numberToWords(value: number): string {
  if (!Number.isInteger(value) || value < 0 || value > 999_999_999) return String(value)
  if (value === 0) return 'zero'
  const millions = Math.floor(value / 1_000_000)
  const thousands = Math.floor((value % 1_000_000) / 1000)
  const rest = value % 1000

  const lowerPart = (() => {
    if (thousands === 0) return rest === 0 ? '' : below1000(rest)
    const thousandsText = thousands === 1 ? 'mil' : `${below1000(thousands)} mil`
    return join(thousandsText, rest, below1000(rest))
  })()
  const lowerValue = value % 1_000_000

  if (millions === 0) return lowerPart
  const millionsText = millions === 1 ? 'um milhão' : `${below1000(millions)} milhões`
  return join(millionsText, lowerValue, lowerPart)
}

/** Centavos por extenso: 2490000 → "vinte e quatro mil e novecentos reais". */
export function centsToWords(cents: number): string {
  if (!Number.isInteger(cents) || cents < 0) return ''
  const reais = Math.floor(cents / 100)
  const centavos = cents % 100
  const reaisText =
    reais === 0
      ? ''
      : `${numberToWords(reais)} ${reais === 1 ? 'real' : reais % 1_000_000 === 0 ? 'de reais' : 'reais'}`
  const centavosText =
    centavos === 0 ? '' : `${numberToWords(centavos)} ${centavos === 1 ? 'centavo' : 'centavos'}`
  if (reaisText && centavosText) return `${reaisText} e ${centavosText}`
  return reaisText || centavosText || 'zero real'
}

/** "5 (cinco)" — o formato dos contratos. */
export const countInWords = (value: number): string => `${value} (${numberToWords(value)})`
