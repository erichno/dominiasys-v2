import { AccessPolicy } from './access-policy'

describe('AccessPolicy', () => {
  it('superadmin pode tudo, mesmo numa funcionalidade que o banco ainda não conhece', () => {
    const policy = new AccessPolicy('superadmin', {})
    expect(policy.can('qualquer-coisa', 2)).toBe(true)
  })

  it('respeita o nível devolvido pelo banco', () => {
    const policy = new AccessPolicy('admin', { consulting: 1, solutions: 2 })
    expect(policy.can('consulting', 1)).toBe(true)
    expect(policy.can('consulting', 2)).toBe(false)
    expect(policy.can('solutions', 2)).toBe(true)
  })

  it('funcionalidade desconhecida ou sem nível nega', () => {
    const policy = new AccessPolicy('staff', { consulting: 0 })
    expect(policy.can('consulting')).toBe(false)
    expect(policy.can('inexistente')).toBe(false)
  })

  it('não confia em níveis fora de 0–2 vindos da rede', () => {
    const policy = new AccessPolicy('staff', { a: 99, b: '2', c: -1, d: null })
    expect(['a', 'b', 'c', 'd'].map((key) => policy.levelOf(key))).toEqual([0, 0, 0, 0])
  })

  it('canAny libera se QUALQUER funcionalidade tiver o nível', () => {
    const policy = new AccessPolicy('staff', { b: 2 })
    expect(policy.canAny(['a', 'b'], 2)).toBe(true)
    expect(policy.canAny(['a', 'c'])).toBe(false)
  })
})
