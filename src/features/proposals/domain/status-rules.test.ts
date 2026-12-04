import { describe, expect, it } from 'vitest'
import { canTransition, isEditable, isExpired } from './status-rules'

describe('status da proposta', () => {
  it('só avança pelos caminhos permitidos', () => {
    expect(canTransition('rascunho', 'enviada')).toBe(true)
    expect(canTransition('rascunho', 'aprovada')).toBe(false)
    expect(canTransition('enviada', 'aprovada')).toBe(true)
    expect(canTransition('enviada', 'rascunho')).toBe(true)
    expect(canTransition('aprovada', 'rascunho')).toBe(false)
    expect(canTransition('recusada', 'rascunho')).toBe(true)
  })

  it('só o rascunho é editável', () => {
    expect(isEditable('rascunho')).toBe(true)
    expect(isEditable('enviada')).toBe(false)
  })

  it('vencida: validade passada e ainda sem decisão', () => {
    expect(isExpired('enviada', '2026-12-01', '2026-12-04')).toBe(true)
    expect(isExpired('enviada', '2026-12-04', '2026-12-04')).toBe(false)
    expect(isExpired('aprovada', '2026-12-01', '2026-12-04')).toBe(false)
    expect(isExpired('enviada', '', '2026-12-04')).toBe(false)
  })
})
