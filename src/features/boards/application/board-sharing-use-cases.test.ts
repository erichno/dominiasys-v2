import { describe, expect, it } from 'vitest'
import { createFakeBoards } from '../testing/fakes'

const setup = () => {
  const fake = createFakeBoards()
  return { fake, sharing: fake.services.sharing }
}

describe('compartilhar um quadro', () => {
  it('convida por e-mail quando não há senha', async () => {
    const { fake, sharing } = setup()
    const result = await sharing.share('board-1', { email: ' Ana@Ex.com ', name: 'Ana Souza', password: '' })
    expect(result).toEqual({ ok: true, value: { created: true, invited: true } })
    expect(fake.sharing.calls).toEqual(['add:board-1:ana@ex.com:Ana Souza:convite'])
  })

  it('com senha, a pessoa já entra com ela', async () => {
    const { fake, sharing } = setup()
    const result = await sharing.share('board-1', {
      email: 'ana@ex.com',
      name: 'Ana',
      password: 'senha-bem-longa',
    })
    expect(result).toMatchObject({ ok: true, value: { invited: false } })
    expect(fake.sharing.calls[0]).toContain(':senha')
  })

  it('não vai ao servidor com dados inválidos', async () => {
    const { fake, sharing } = setup()
    expect(await sharing.share('board-1', { email: 'ana', name: '', password: '' })).toMatchObject({
      ok: false,
    })
    expect(
      await sharing.share('board-1', { email: 'ana@ex.com', name: '', password: 'curta' }),
    ).toMatchObject({ ok: false, error: { code: 'password-too-short' } })
    expect(fake.sharing.calls).toEqual([])
  })

  it('repassa a recusa do servidor (ex.: e-mail de quem é da equipe)', async () => {
    const { fake, sharing } = setup()
    fake.sharing.failWith = 'Este e-mail é de Beto, da equipe.'
    expect(await sharing.share('board-1', { email: 'beto@ex.com', name: '', password: '' })).toMatchObject({
      ok: false,
      error: { message: 'Este e-mail é de Beto, da equipe.' },
    })
  })

  it('lista, tira do quadro e troca a senha (com a mesma validação)', async () => {
    const { fake, sharing } = setup()
    await sharing.share('board-1', { email: 'ana@ex.com', name: 'Ana', password: '' })
    const listed = await sharing.members('board-1')
    expect(listed.ok && listed.value).toHaveLength(1)

    expect(await sharing.setPassword('board-1', 'guest-1', 'curta')).toMatchObject({ ok: false })
    expect(await sharing.setPassword('board-1', 'guest-1', 'senha-bem-longa')).toEqual({
      ok: true,
      value: undefined,
    })
    expect(await sharing.unshare('board-1', 'guest-1')).toEqual({ ok: true, value: { blocked: true } })
    expect(fake.sharing.members).toEqual([])
  })
})
