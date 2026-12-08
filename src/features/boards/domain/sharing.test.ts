import { describe, expect, it } from 'vitest'
import {
  generatePassword,
  memberStatus,
  parseShareInput,
  SHARE_PASSWORD_MIN,
  type BoardMember,
} from './sharing'

const member = (overrides: Partial<BoardMember> = {}): BoardMember => ({
  userId: 'u1',
  name: 'Ana',
  email: 'ana@ex.com',
  active: true,
  invitePending: false,
  addedAt: '2026-12-01T10:00:00Z',
  firstSeenAt: null,
  lastSeenAt: null,
  visits: 0,
  ...overrides,
})

describe('memberStatus', () => {
  it('já entrou quando tem primeira visita', () => {
    expect(memberStatus(member({ firstSeenAt: '2026-12-02T09:00:00Z', invitePending: true }))).toBe('entered')
  })
  it('convite pendente: ainda nem definiu a senha', () => {
    expect(memberStatus(member({ invitePending: true }))).toBe('invite-pending')
  })
  it('tem conta pronta mas nunca abriu o quadro', () => {
    expect(memberStatus(member())).toBe('never-entered')
  })
})

describe('parseShareInput', () => {
  it('normaliza e-mail e nome; sem senha é convite por e-mail', () => {
    expect(parseShareInput({ email: '  Ana@Ex.COM ', name: '  Ana   Souza ', password: '' })).toEqual({
      ok: true,
      value: { email: 'ana@ex.com', name: 'Ana Souza', password: null },
    })
  })

  it('o nome é opcional (quem já tem conta não precisa)', () => {
    expect(parseShareInput({ email: 'ana@ex.com', name: '', password: '' })).toMatchObject({
      ok: true,
      value: { name: null },
    })
  })

  it('recusa e-mail vazio ou inválido, nome de uma letra e senha curta', () => {
    expect(parseShareInput({ email: '', name: '', password: '' })).toMatchObject({ ok: false })
    expect(parseShareInput({ email: 'ana', name: '', password: '' })).toMatchObject({ ok: false })
    expect(parseShareInput({ email: 'a@b.co', name: 'A', password: '' })).toMatchObject({ ok: false })
    expect(parseShareInput({ email: 'a@b.co', name: '', password: 'curta' })).toMatchObject({
      ok: false,
      error: { code: 'password-too-short' },
    })
  })

  it('aceita senha com o mínimo exigido', () => {
    const password = 'x'.repeat(SHARE_PASSWORD_MIN)
    expect(parseShareInput({ email: 'a@b.co', name: '', password })).toMatchObject({
      ok: true,
      value: { password },
    })
  })
})

describe('generatePassword', () => {
  it('gera senha com o tamanho pedido e sem caracteres ambíguos', () => {
    let seed = 7
    const random = (max: number) => (seed = (seed * 31 + 11) % 9973) % max
    const password = generatePassword(random)
    expect(password).toHaveLength(14)
    expect(password).not.toMatch(/[0OlI1]/)
    expect(password.length).toBeGreaterThanOrEqual(SHARE_PASSWORD_MIN)
  })
})
