import { parseEmail, parseFullName, parsePassword, PASSWORD_MIN_LENGTH } from './credentials'

describe('parseEmail', () => {
  it('normaliza espaços e caixa', () => {
    expect(parseEmail('  Maria@Dominia.COM ')).toEqual({ ok: true, value: 'maria@dominia.com' })
  })
  it.each(['', '   ', 'semarroba', 'a@b', 'a b@c.com'])('recusa %j', (raw) => {
    expect(parseEmail(raw).ok).toBe(false)
  })
})

describe('parsePassword', () => {
  it('exige o comprimento mínimo', () => {
    expect(parsePassword('a'.repeat(PASSWORD_MIN_LENGTH - 1)).ok).toBe(false)
    expect(parsePassword('a'.repeat(PASSWORD_MIN_LENGTH)).ok).toBe(true)
  })
  it('limita a 72 bytes (limite do bcrypt), contando bytes e não caracteres', () => {
    expect(parsePassword('a'.repeat(72)).ok).toBe(true)
    expect(parsePassword('a'.repeat(73)).ok).toBe(false)
    expect(parsePassword('é'.repeat(37)).ok).toBe(false) // 74 bytes
  })
})

describe('parseFullName', () => {
  it('colapsa espaços e exige 2+ caracteres', () => {
    expect(parseFullName('  Ana   Paula ')).toEqual({ ok: true, value: 'Ana Paula' })
    expect(parseFullName('A').ok).toBe(false)
  })
})
