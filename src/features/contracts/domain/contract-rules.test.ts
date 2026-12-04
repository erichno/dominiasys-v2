import { describe, expect, it } from 'vitest'
import { canTransition, isEditable } from './contract-rules'

describe('situação do contrato', () => {
  it('segue só os caminhos permitidos', () => {
    expect(canTransition('rascunho', 'enviado')).toBe(true)
    expect(canTransition('rascunho', 'assinado')).toBe(false)
    expect(canTransition('enviado', 'assinado')).toBe(true)
    expect(canTransition('enviado', 'rascunho')).toBe(true)
    expect(canTransition('assinado', 'cancelado')).toBe(false)
    expect(canTransition('cancelado', 'rascunho')).toBe(false)
  })

  it('só o rascunho é editável', () => {
    expect(isEditable('rascunho')).toBe(true)
    expect(isEditable('enviado')).toBe(false)
  })
})
