import { AiError } from '../_shared/ai/domain.ts'
import { parseTranscription } from './rules.ts'

const form = (fields: Record<string, string | Blob>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.append(name, value)
  return data
}

describe('pedido de transcrição', () => {
  it('lê o áudio, o uso e o idioma; tira os parâmetros do tipo', async () => {
    const command = await parseTranscription(
      form({
        purpose: 'reunioes.ata',
        audio: new Blob([new Uint8Array([1, 2])], { type: 'audio/webm;codecs=opus' }),
      }),
    )
    expect(command).toMatchObject({
      purpose: 'reunioes.ata',
      request: { mime: 'audio/webm', language: 'pt' },
    })
    expect((command as { request: { audio: Uint8Array } }).request.audio).toEqual(new Uint8Array([1, 2]))
  })

  it('recusa uso inválido, áudio ausente ou vazio e idioma estranho', async () => {
    const audio = new Blob([new Uint8Array([1])], { type: 'audio/mpeg' })
    expect(await parseTranscription(form({ purpose: 'Não Vale', audio }))).toBeInstanceOf(AiError)
    expect(await parseTranscription(form({ purpose: 'padrao' }))).toBeInstanceOf(AiError)
    expect(await parseTranscription(form({ audio: new Blob([]) }))).toBeInstanceOf(AiError)
    expect(await parseTranscription(form({ audio, language: 'português' }))).toBeInstanceOf(AiError)
  })
})
