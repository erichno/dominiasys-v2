import { describe, expect, it } from 'vitest'
import { EMPTY_BOARD_DRAFT } from './board'
import { parseBoardDraft, parseColor, parseComment, parseLabel } from './validation'

describe('parseBoardDraft', () => {
  const valid = { ...EMPTY_BOARD_DRAFT, title: '  Produto  ' }

  it('normaliza o formulário', () => {
    expect(parseBoardDraft({ ...valid, accessLink: '  ' })).toEqual({
      ok: true,
      value: { ...valid, title: 'Produto', accessLink: null },
    })
  })

  it('exige nome', () => {
    expect(parseBoardDraft({ ...valid, title: ' ' })).toMatchObject({
      ok: false,
      error: { code: 'required' },
    })
  })

  it('aceita só links http(s)', () => {
    expect(parseBoardDraft({ ...valid, accessLink: 'https://github.com/dominia' }).ok).toBe(true)
    expect(parseBoardDraft({ ...valid, accessLink: 'javascript:alert(1)' })).toMatchObject({
      error: { code: 'link-invalid' },
    })
    expect(parseBoardDraft({ ...valid, accessLink: 'ftp://x.com' })).toMatchObject({
      error: { code: 'link-invalid' },
    })
  })

  it('recusa cor e tipo inválidos', () => {
    expect(parseBoardDraft({ ...valid, color: 'azul' })).toMatchObject({ error: { code: 'color-invalid' } })
    expect(parseBoardDraft({ ...valid, type: 'xp' as never })).toMatchObject({
      error: { code: 'type-invalid' },
    })
  })
})

describe('campos de texto', () => {
  it('rótulo: nome e cor', () => {
    expect(parseLabel(' Bug ', '#FF0000')).toEqual({ ok: true, value: { name: 'Bug', color: '#ff0000' } })
    expect(parseLabel('', '#ff0000').ok).toBe(false)
    expect(parseColor('#12345').ok).toBe(false)
  })

  it('comentário', () => {
    expect(parseComment('  oi ')).toEqual({ ok: true, value: 'oi' })
    expect(parseComment('x'.repeat(2001)).ok).toBe(false)
  })
})
