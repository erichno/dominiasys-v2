import { resolvePostLoginPath } from './navigation'

describe('resolvePostLoginPath', () => {
  it('volta para onde a pessoa estava dentro do painel', () => {
    expect(resolvePostLoginPath('/painel/usuarios')).toBe('/painel/usuarios')
    expect(resolvePostLoginPath('/painel?x=1')).toBe('/painel?x=1')
  })

  it.each([
    undefined,
    null,
    42,
    '',
    '/',
    '/login',
    'https://evil.com',
    '//evil.com',
    '/painel//evil.com',
    '/painel\\evil',
    '/painelx',
  ])('não aceita %j (open redirect) e cai no painel', (from) => {
    expect(resolvePostLoginPath(from)).toBe('/painel')
  })
})

describe('resolvePostLoginPath — convidado', () => {
  it('o convidado volta para o quadro que abriu, dentro da área dele', () => {
    expect(resolvePostLoginPath('/quadros/abc', true)).toBe('/quadros/abc')
    expect(resolvePostLoginPath('/quadros', true)).toBe('/quadros')
  })

  it.each([
    undefined,
    '/painel/quadros',
    'https://evil.com',
    '//evil.com',
    '/quadros//evil.com',
    '/quadrosx',
  ])('não aceita %j e cai nos quadros dele', (from) => {
    expect(resolvePostLoginPath(from, true)).toBe('/quadros')
  })

  it('a equipe não é levada para a área do convidado', () => {
    expect(resolvePostLoginPath('/quadros/abc')).toBe('/painel')
  })
})
