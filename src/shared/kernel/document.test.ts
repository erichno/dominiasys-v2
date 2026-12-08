import { describe, expect, it } from 'vitest'
import { formatDocument, isValidCnpj, isValidCpf, onlyDigits } from './document'

describe('documento', () => {
  it('confere CPF e CNPJ pelos dígitos verificadores', () => {
    expect(isValidCpf('52998224725')).toBe(true)
    expect(isValidCpf('52998224726')).toBe(false)
    expect(isValidCpf('11111111111')).toBe(false)
    expect(isValidCnpj('11222333000181')).toBe(true)
    expect(isValidCnpj('11222333000182')).toBe(false)
    expect(isValidCnpj('00000000000000')).toBe(false)
  })

  it('aplica a máscara', () => {
    expect(formatDocument('11222333000181')).toBe('11.222.333/0001-81')
    expect(formatDocument('52998224725')).toBe('529.982.247-25')
    expect(formatDocument('123')).toBe('123')
    expect(onlyDigits('11.222.333/0001-81')).toBe('11222333000181')
  })
})
