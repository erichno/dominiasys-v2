import { describe, expect, it } from 'vitest'
import { parseShareRequest, planAdd, shouldBlockAfterRemoval } from './rules.ts'

const BOARD = '11000000-0000-0000-0000-00000000000a'
const USER = '00000000-0000-0000-0000-0000000000c3'

describe('board-share/rules — pedido', () => {
  it('exige um quadro válido', () => {
    expect(parseShareRequest({ action: 'list', board_id: 'x' })).toMatchObject({ ok: false })
    expect(parseShareRequest({ action: 'list', board_id: BOARD })).toEqual({
      ok: true,
      value: { action: 'list', boardId: BOARD },
    })
  })

  it('convidar: e-mail normalizado, nome e senha opcionais', () => {
    expect(parseShareRequest({ action: 'add', board_id: BOARD, email: '  Ana@Ex.COM ' })).toEqual({
      ok: true,
      value: { action: 'add', boardId: BOARD, email: 'ana@ex.com', name: null, password: null },
    })
    expect(
      parseShareRequest({
        action: 'add',
        board_id: BOARD,
        email: 'a@b.co',
        name: ' Ana  Souza ',
        password: 'senha-bem-longa',
      }),
    ).toMatchObject({ ok: true, value: { name: 'Ana Souza', password: 'senha-bem-longa' } })
  })

  it('recusa e-mail inválido, nome curto demais e senha curta', () => {
    expect(parseShareRequest({ action: 'add', board_id: BOARD, email: 'nao-e-email' })).toMatchObject({
      ok: false,
    })
    expect(parseShareRequest({ action: 'add', board_id: BOARD, email: 'a@b.co', name: 'A' })).toMatchObject({
      ok: false,
    })
    expect(
      parseShareRequest({ action: 'add', board_id: BOARD, email: 'a@b.co', password: 'curta' }),
    ).toMatchObject({ ok: false })
  })

  it('remover, reiniciar e definir senha pedem um participante válido', () => {
    expect(parseShareRequest({ action: 'remove', board_id: BOARD, user_id: 'x' })).toMatchObject({
      ok: false,
    })
    expect(parseShareRequest({ action: 'remove', board_id: BOARD, user_id: USER })).toMatchObject({
      ok: true,
      value: { action: 'remove', userId: USER },
    })
    expect(parseShareRequest({ action: 'set_password', board_id: BOARD, user_id: USER })).toMatchObject({
      ok: false,
    })
    expect(
      parseShareRequest({
        action: 'set_password',
        board_id: BOARD,
        user_id: USER,
        password: 'senha-bem-longa',
      }),
    ).toMatchObject({ ok: true, value: { password: 'senha-bem-longa' } })
  })

  it('ação desconhecida é recusada', () => {
    expect(parseShareRequest({ action: 'apagar-tudo', board_id: BOARD })).toMatchObject({ ok: false })
  })
})

describe('board-share/rules — quem pode ser incluído', () => {
  it('e-mail novo: cria a conta, mas só com nome', () => {
    expect(planAdd(null, 'Ana')).toEqual({ kind: 'create', name: 'Ana' })
    expect(planAdd(null, null)).toMatchObject({ kind: 'refuse', violation: { status: 400 } })
  })

  it('convidado que já existe é reaproveitado (outro quadro, ou volta depois de bloqueado)', () => {
    expect(planAdd({ role: 'collaborator', fullName: 'Ana' }, null)).toEqual({ kind: 'reuse' })
  })

  it('quem é da equipe não entra por aqui', () => {
    for (const role of ['staff', 'admin', 'superadmin']) {
      expect(planAdd({ role, fullName: 'Beto' }, 'Beto')).toMatchObject({
        kind: 'refuse',
        violation: { status: 409 },
      })
    }
  })
})

describe('board-share/rules — remoção', () => {
  it('bloqueia o login só quando não sobra nenhum quadro', () => {
    expect(shouldBlockAfterRemoval(0)).toBe(true)
    expect(shouldBlockAfterRemoval(2)).toBe(false)
  })
})
