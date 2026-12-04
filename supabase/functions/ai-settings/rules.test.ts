import { AiError, checkImages } from '../_shared/ai/domain.ts'
import { parseCommand, TEST_IMAGE_REQUEST } from './rules.ts'

describe('ai-settings/rules', () => {
  it('conectar exige provedor conhecido e chave válida', () => {
    expect(parseCommand({ action: 'connect', provider: 'openai', apiKey: ' sk-12345678 ' })).toEqual({
      action: 'connect',
      provider: 'openai',
      apiKey: 'sk-12345678',
    })
    expect(parseCommand({ action: 'connect', provider: 'openai', apiKey: '' })).toBeInstanceOf(AiError)
    expect(parseCommand({ action: 'connect', provider: 'skynet', apiKey: 'sk-12345678' })).toBeInstanceOf(
      AiError,
    )
  })

  it('testar exige o modelo', () => {
    expect(parseCommand({ action: 'test', provider: 'gemini', modelId: 'gemini-x' })).toEqual({
      action: 'test',
      model: { provider: 'gemini', modelId: 'gemini-x' },
      withImage: false,
    })
    expect(
      parseCommand({ action: 'test', provider: 'openai', modelId: 'gpt', withImage: true }),
    ).toMatchObject({ withImage: true })
    expect(parseCommand({ action: 'test', provider: 'gemini' })).toBeInstanceOf(AiError)
  })

  it('atualizar e desconectar só precisam do provedor; ação desconhecida é recusada', () => {
    expect(parseCommand({ action: 'refresh', provider: 'groq' })).toEqual({
      action: 'refresh',
      provider: 'groq',
    })
    expect(parseCommand({ action: 'disconnect', provider: 'nvidia' })).toEqual({
      action: 'disconnect',
      provider: 'nvidia',
    })
    expect(parseCommand({ action: 'drop', provider: 'openai' })).toMatchObject({
      message: 'Ação desconhecida.',
    })
  })

  it('a imagem de teste é um PNG válido para todos os provedores', () => {
    expect(checkImages(TEST_IMAGE_REQUEST.images)).toBeNull()
    expect(atob(TEST_IMAGE_REQUEST.images![0]!.data).slice(1, 4)).toBe('PNG')
  })
})
