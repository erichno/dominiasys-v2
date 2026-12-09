// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { MASK, setValuesHidden, useValuesPrivacy } from './privacy'

afterEach(() => act(() => setValuesHidden(false)))

describe('ocultar valores', () => {
  it('começa mostrando e o mask devolve o texto original', () => {
    const { result } = renderHook(() => useValuesPrivacy())
    expect(result.current.hidden).toBe(false)
    expect(result.current.mask('R$ 1.250,00')).toBe('R$ 1.250,00')
  })

  it('ao alternar, troca o valor pela máscara em todos que usam o hook', () => {
    const a = renderHook(() => useValuesPrivacy())
    const b = renderHook(() => useValuesPrivacy())
    act(() => a.result.current.toggle())
    expect(a.result.current.mask('R$ 1.250,00')).toBe(MASK)
    expect(b.result.current.hidden).toBe(true)
    act(() => b.result.current.toggle())
    expect(a.result.current.hidden).toBe(false)
  })

  it('guarda a escolha no navegador', () => {
    act(() => setValuesHidden(true))
    expect(localStorage.getItem('dominia:ocultar-valores')).toBe('1')
    act(() => setValuesHidden(false))
    expect(localStorage.getItem('dominia:ocultar-valores')).toBeNull()
  })
})
