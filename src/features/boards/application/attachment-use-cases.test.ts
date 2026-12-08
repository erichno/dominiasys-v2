import { describe, expect, it } from 'vitest'
import { MAX_ATTACHMENT_BYTES, MAX_ATTACHMENTS_PER_CARD, type CardAttachment } from '../domain/attachment'
import { createFakeBoards } from '../testing/fakes'

const file = (name = 'plano.pdf', type = 'application/pdf', bytes = 4) =>
  new File([new Uint8Array(bytes)], name, { type })

describe('attachment use cases', () => {
  it('envia o arquivo e devolve o anexo', async () => {
    const { services, attachments } = createFakeBoards()
    const result = await services.attachments.add('card-1', file(), [])
    expect(result).toMatchObject({
      ok: true,
      value: { cardId: 'card-1', fileName: 'plano.pdf', mimeType: 'application/pdf', sizeBytes: 4 },
    })
    expect(attachments.calls).toEqual(['upload:card-1:plano.pdf'])
  })

  it('sem tipo informado, vale o genérico', async () => {
    const { services } = createFakeBoards()
    const result = await services.attachments.add('card-1', file('dados.xlsx', ''), [])
    expect(result).toMatchObject({ ok: true, value: { mimeType: 'application/octet-stream' } })
  })

  it('recusa arquivo vazio ou grande demais sem chamar o armazenamento', async () => {
    const { services, attachments } = createFakeBoards()
    expect(await services.attachments.add('card-1', file('a.pdf', '', 0), [])).toMatchObject({ ok: false })
    const huge = { name: 'v.mov', size: MAX_ATTACHMENT_BYTES + 1 } as File
    expect(await services.attachments.add('card-1', huge, [])).toMatchObject({
      ok: false,
      error: { code: 'file-too-large' },
    })
    expect(attachments.calls).toEqual([])
  })

  it('recusa quando o card já está cheio', async () => {
    const { services, attachments } = createFakeBoards()
    const full = Array.from(
      { length: MAX_ATTACHMENTS_PER_CARD },
      (_, index) => ({ id: `a${index}` }) as CardAttachment,
    )
    expect(await services.attachments.add('card-1', file(), full)).toMatchObject({
      ok: false,
      error: { code: 'attachments-full' },
    })
    expect(attachments.calls).toEqual([])
  })

  it('falha do armazenamento volta como erro', async () => {
    const { services, attachments } = createFakeBoards()
    attachments.fail = true
    expect(await services.attachments.add('card-1', file(), [])).toMatchObject({ ok: false })
  })

  it('lista, remove e gera link para abrir ou baixar', async () => {
    const { services, attachments } = createFakeBoards()
    const created = await services.attachments.add('card-1', file(), [])
    if (!created.ok) throw new Error('esperava sucesso')
    expect(await services.attachments.list('card-1')).toMatchObject({
      ok: true,
      value: [{ id: created.value.id }],
    })
    expect(await services.attachments.link(created.value, 'download')).toEqual({
      ok: true,
      value: `https://files.test/${created.value.path}?download`,
    })
    expect(await services.attachments.remove(created.value)).toEqual({ ok: true, value: undefined })
    expect(attachments.items).toEqual([])
  })
})

describe('excluir card com anexos', () => {
  it('apaga os arquivos depois de apagar o card', async () => {
    const { services, cards, attachments } = createFakeBoards()
    await services.attachments.add('card-1', file(), [])
    attachments.calls.length = 0
    expect((await services.cards.remove('card-1')).ok).toBe(true)
    expect(cards.calls).toEqual(['deleteCard:card-1'])
    expect(attachments.calls).toEqual(['list:card-1', 'discardFiles:att-1'])
  })

  it('se o card não puder ser apagado, os arquivos ficam', async () => {
    const { services, cards, attachments } = createFakeBoards()
    await services.attachments.add('card-1', file(), [])
    attachments.calls.length = 0
    cards.fail = true
    expect((await services.cards.remove('card-1')).ok).toBe(false)
    expect(attachments.calls).toEqual(['list:card-1'])
  })
})
