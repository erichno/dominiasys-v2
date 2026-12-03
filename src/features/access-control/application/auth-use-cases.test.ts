import { appError, err } from '@/shared/kernel/result'
import { accessContext, FakeAccessRepository, FakeAuthGateway, fakeServices, session } from '../testing/fakes'

describe('casos de uso de autenticação', () => {
  it('entra normalizando o e-mail', async () => {
    const { services, auth } = fakeServices()
    const result = await services.auth.signIn('  Maria@Dominia.com ', 'senha-qualquer')
    expect(result.ok).toBe(true)
    expect(auth.calls).toContain('signIn:maria@dominia.com:senha-qualquer')
  })

  it('não chama o backend com e-mail inválido ou senha vazia', async () => {
    const { services, auth } = fakeServices()
    expect((await services.auth.signIn('invalido', 'x')).ok).toBe(false)
    expect((await services.auth.signIn('a@b.com', '')).ok).toBe(false)
    expect(auth.calls).toEqual([])
  })

  it('repassa o erro do backend (credenciais inválidas)', async () => {
    const { services, auth } = fakeServices()
    auth.signInResult = err(appError('invalid-credentials', 'E-mail ou senha incorretos.'))
    const result = await services.auth.signIn('a@b.com', 'errada')
    expect(result).toEqual({
      ok: false,
      error: { code: 'invalid-credentials', message: 'E-mail ou senha incorretos.' },
    })
  })

  it('recuperação de senha valida o e-mail antes de enviar', async () => {
    const { services, auth } = fakeServices()
    expect((await services.auth.requestPasswordReset('x')).ok).toBe(false)
    expect((await services.auth.requestPasswordReset('A@B.com')).ok).toBe(true)
    expect(auth.calls).toEqual(['reset:a@b.com'])
  })

  it('nova senha fraca nunca chega ao backend', async () => {
    const { services, auth } = fakeServices()
    expect((await services.auth.setNewPassword('curta')).ok).toBe(false)
    expect(auth.calls).toEqual([])
    expect((await services.auth.setNewPassword('uma-senha-bem-longa')).ok).toBe(true)
  })

  it('restaura a sessão e carrega o contexto de acesso', async () => {
    const auth = new FakeAuthGateway(session('u9'))
    const access = new FakeAccessRepository(accessContext('admin'))
    const { services } = fakeServices({ auth, access })
    expect(await services.auth.restoreSession()).toEqual(session('u9'))
    const loaded = await services.auth.loadAccessContext()
    expect(loaded.ok && loaded.value.profile.role).toBe('admin')
  })
})
