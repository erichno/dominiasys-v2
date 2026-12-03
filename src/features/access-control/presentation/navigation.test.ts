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
