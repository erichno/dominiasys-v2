import { AiError, base64Bytes, checkImages, normalizeModels, parseApiKey, redact } from '../domain.ts'
import type { HttpRequest, HttpResponse, HttpTransport } from '../ports.ts'
import { createFetchTransport, explainFailure, pick } from './http.ts'
import { createProviderAdapters } from './index.ts'

/** Transporte falso: responde por trecho da URL e guarda o que foi pedido. */
function transport(routes: Record<string, HttpResponse | HttpResponse[]>) {
  const calls: { url: string; request: HttpRequest }[] = []
  const http: HttpTransport = async (url, request = {}) => {
    calls.push({ url, request })
    const match = Object.keys(routes).find((part) => url.includes(part))
    if (!match) throw new Error(`rota não simulada: ${url}`)
    const route = routes[match]!
    return Array.isArray(route) ? route.shift()! : route
  }
  return { http, calls }
}

const ok = (body: unknown): HttpResponse => ({ ok: true, status: 200, body })
const REQUEST = { system: 'S', user: 'U', maxTokens: 100, timeoutMs: 1000 }

describe('OpenAI (protocolo compatível, também Groq e NVIDIA)', () => {
  it('lista só modelos de texto, mais novos primeiro', async () => {
    const { http, calls } = transport({
      '/models': ok({
        data: [
          { id: 'gpt-old', created: 1 },
          { id: 'text-embedding-3', created: 9 },
          { id: 'gpt-new', created: 5 },
        ],
      }),
    })
    const models = await createProviderAdapters(http).openai.listModels('sk-1')
    expect(models.map((m) => m.id)).toEqual(['gpt-new', 'gpt-old'])
    expect(calls[0]).toMatchObject({
      url: 'https://api.openai.com/v1/models',
      request: { headers: { Authorization: 'Bearer sk-1' } },
    })
  })

  it('responde texto e informa os tokens', async () => {
    const { http, calls } = transport({
      '/chat/completions': ok({
        choices: [{ message: { content: ' Olá ' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 7, completion_tokens: 3 },
      }),
    })
    const adapters = createProviderAdapters(http)
    expect(await adapters.openai.complete('sk-1', 'gpt-new', REQUEST)).toEqual({
      text: 'Olá',
      usage: { input: 7, output: 3 },
    })
    expect(calls[0]?.request.body).toMatchObject({ model: 'gpt-new', max_completion_tokens: 100 })
    await adapters.groq.complete('gk', 'llama', REQUEST)
    expect(calls[1]?.url).toBe('https://api.groq.com/openai/v1/chat/completions')
    expect(calls[1]?.request.body).toMatchObject({ max_tokens: 100 })
  })

  it('resposta cortada ou vazia vira erro claro', async () => {
    const { http } = transport({
      '/chat/completions': [
        ok({ choices: [{ message: { content: 'meio' }, finish_reason: 'length' }] }),
        ok({ choices: [{ message: { content: '   ' } }] }),
      ],
    })
    const openai = createProviderAdapters(http).openai
    await expect(openai.complete('k', 'm', REQUEST)).rejects.toThrow(/limite de resposta/)
    await expect(openai.complete('k', 'm', REQUEST)).rejects.toThrow(/não devolveu texto/)
  })
})

describe('Anthropic', () => {
  it('pagina a lista de modelos e usa o nome de exibição', async () => {
    const { http, calls } = transport({
      '/v1/models': [
        ok({ data: [{ id: 'claude-a', display_name: 'Claude A' }], has_more: true, last_id: 'claude-a' }),
        ok({ data: [{ id: 'claude-b' }], has_more: false }),
      ],
    })
    const models = await createProviderAdapters(http).anthropic.listModels('sk-ant')
    expect(models).toEqual([
      { id: 'claude-a', label: 'Claude A (claude-a)' },
      { id: 'claude-b', label: 'claude-b' },
    ])
    expect(calls[1]?.url).toContain('after_id=claude-a')
    expect(calls[0]?.request.headers).toMatchObject({
      'x-api-key': 'sk-ant',
      'anthropic-version': '2023-06-01',
    })
  })

  it('junta os blocos de texto e informa os tokens', async () => {
    const { http, calls } = transport({
      '/v1/messages': ok({
        content: [
          { type: 'thinking', thinking: '…' },
          { type: 'text', text: 'Oi' },
          { type: 'text', text: '!' },
        ],
        stop_reason: 'end_turn',
        usage: { input_tokens: 4, output_tokens: 2 },
      }),
    })
    expect(await createProviderAdapters(http).anthropic.complete('k', 'claude-a', REQUEST)).toEqual({
      text: 'Oi!',
      usage: { input: 4, output: 2 },
    })
    expect(calls[0]?.request.body).toMatchObject({
      system: 'S',
      max_tokens: 100,
      messages: [{ role: 'user', content: 'U' }],
    })
  })
})

describe('Gemini', () => {
  it('lista só modelos que geram texto', async () => {
    const { http } = transport({
      '/v1beta/models?': ok({
        models: [
          {
            name: 'models/gemini-x',
            displayName: 'Gemini X',
            supportedGenerationMethods: ['generateContent'],
          },
          { name: 'models/text-embedding', supportedGenerationMethods: ['embedContent'] },
          { name: 'models/imagen-3', supportedGenerationMethods: ['generateContent'] },
        ],
      }),
    })
    expect(await createProviderAdapters(http).gemini.listModels('g')).toEqual([
      { id: 'gemini-x', label: 'Gemini X (gemini-x)' },
    ])
  })

  it('ignora o raciocínio no texto, mas conta os tokens dele como saída', async () => {
    const { http } = transport({
      ':generateContent': ok({
        candidates: [
          {
            content: { parts: [{ text: 'pensando', thought: true }, { text: 'Pronto' }] },
            finishReason: 'STOP',
          },
        ],
        usageMetadata: { promptTokenCount: 5, candidatesTokenCount: 1, thoughtsTokenCount: 9 },
      }),
    })
    expect(await createProviderAdapters(http).gemini.complete('g', 'gemini-x', REQUEST)).toEqual({
      text: 'Pronto',
      usage: { input: 5, output: 10 },
    })
  })
})

describe('imagens no pedido (visão)', () => {
  const IMG = { mime: 'image/jpeg' as const, data: 'QUJD' }
  const WITH_IMAGES = { ...REQUEST, images: [IMG, { mime: 'image/png' as const, data: 'REVG' }] }
  const reply = {
    '/v1/messages': ok({ content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn' }),
    '/chat/completions': ok({ choices: [{ message: { content: 'ok' } }] }),
    ':generateContent': ok({ candidates: [{ content: { parts: [{ text: 'ok' }] } }] }),
  }

  it('cada provedor recebe as imagens no próprio formato, na ordem', async () => {
    const { http, calls } = transport(reply)
    const adapters = createProviderAdapters(http)
    await adapters.anthropic.complete('k', 'claude', WITH_IMAGES)
    await adapters.openai.complete('k', 'gpt', WITH_IMAGES)
    await adapters.gemini.complete('k', 'gemini', WITH_IMAGES)

    // Anthropic: imagens antes do texto.
    expect(pick(calls[0]?.request.body, 'messages', 0, 'content')).toEqual([
      { type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: 'QUJD' } },
      { type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'REVG' } },
      { type: 'text', text: 'U' },
    ])
    // OpenAI (e Groq/NVIDIA): data URL em partes image_url.
    expect(pick(calls[1]?.request.body, 'messages', 1, 'content')).toEqual([
      { type: 'text', text: 'U' },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,QUJD' } },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,REVG' } },
    ])
    // Gemini: inline_data depois do texto.
    expect(pick(calls[2]?.request.body, 'contents', 0, 'parts')).toEqual([
      { text: 'U' },
      { inline_data: { mime_type: 'image/jpeg', data: 'QUJD' } },
      { inline_data: { mime_type: 'image/png', data: 'REVG' } },
    ])
  })

  it('pedido sem imagens continua só com texto', async () => {
    const { http, calls } = transport(reply)
    const adapters = createProviderAdapters(http)
    await adapters.anthropic.complete('k', 'claude', REQUEST)
    await adapters.openai.complete('k', 'gpt', { ...REQUEST, images: [] })
    await adapters.gemini.complete('k', 'gemini', REQUEST)
    expect(pick(calls[0]?.request.body, 'messages', 0, 'content')).toBe('U')
    expect(pick(calls[1]?.request.body, 'messages', 1, 'content')).toBe('U')
    expect(pick(calls[2]?.request.body, 'contents', 0, 'parts')).toEqual([{ text: 'U' }])
  })
})

describe('transcrição', () => {
  const AUDIO = { audio: new Uint8Array([104, 105]), mime: 'audio/mpeg', language: 'pt', timeoutMs: 1000 }

  it('OpenAI e Groq: upload multipart para /audio/transcriptions com o modelo de áudio', async () => {
    const { http, calls } = transport({ '/audio/transcriptions': ok({ text: ' bom dia ' }) })
    const adapters = createProviderAdapters(http)
    expect(await adapters.openai.transcribe!('sk-1', AUDIO)).toEqual({
      text: 'bom dia',
      model: 'gpt-4o-mini-transcribe',
    })
    expect(await adapters.groq.transcribe!('gk', AUDIO)).toMatchObject({ model: 'whisper-large-v3-turbo' })
    const form = calls[0]!.request.form!
    expect(form.get('model')).toBe('gpt-4o-mini-transcribe')
    expect(form.get('language')).toBe('pt')
    expect((form.get('file') as File).name).toBe('audio.mp3')
    expect(calls[0]?.request.body).toBeUndefined()
    expect(calls[1]?.url).toBe('https://api.groq.com/openai/v1/audio/transcriptions')
  })

  it('Gemini ouve o áudio em base64 com o modelo do uso (ou um que ouve bem)', async () => {
    const { http, calls } = transport({
      ':generateContent': ok({ candidates: [{ content: { parts: [{ text: 'oi' }] } }] }),
    })
    const gemini = createProviderAdapters(http).gemini
    expect(await gemini.transcribe!('g', AUDIO, 'gemini-3-flash')).toEqual({
      text: 'oi',
      model: 'gemini-3-flash',
    })
    expect(await gemini.transcribe!('g', AUDIO, 'gemini-3.1-flash-lite')).toMatchObject({
      model: 'gemini-2.5-flash',
    })
    expect(calls[0]?.request.body).toMatchObject({
      contents: [{ parts: [{}, { inline_data: { mime_type: 'audio/mpeg', data: 'aGk=' } }] }],
    })
  })

  it('Anthropic e NVIDIA não transcrevem', () => {
    const adapters = createProviderAdapters(transport({}).http)
    expect(adapters.anthropic.transcribe).toBeUndefined()
    expect(adapters.nvidia.transcribe).toBeUndefined()
  })
})

describe('erros dos provedores', () => {
  it('traduz o status para uma mensagem de tela, sem a chave', () => {
    expect(explainFailure(401, {}, 'sk-1').message).toMatch(/recusou a chave/)
    expect(explainFailure(429, {}).status).toBe(429)
    expect(explainFailure(503, {}).status).toBe(502)
    const leaked = explainFailure(400, { error: { message: 'bad key sk-secret-123 here' } }, 'sk-secret-123')
    expect(leaked.message).not.toContain('sk-secret-123')
    expect(leaked.message).toContain('•••')
  })

  it('chave recusada na listagem chega como AiError', async () => {
    const { http } = transport({
      '/models': { ok: false, status: 401, body: { error: { message: 'Incorrect API key' } } },
    })
    await expect(createProviderAdapters(http).nvidia.listModels('x')).rejects.toBeInstanceOf(AiError)
  })

  it('transporte real: tempo esgotado e falha de rede viram AiError', async () => {
    const slow = createFetchTransport(
      (async (_url: string, init?: RequestInit) =>
        new Promise((_, reject) =>
          init?.signal?.addEventListener('abort', () =>
            reject(Object.assign(new Error('x'), { name: 'AbortError' })),
          ),
        )) as typeof fetch,
    )
    await expect(slow('https://x', { timeoutMs: 5 })).rejects.toThrow(/demorou demais/)
    const offline = createFetchTransport((async () => {
      throw new TypeError('offline')
    }) as typeof fetch)
    await expect(offline('https://x')).rejects.toThrow(/Não foi possível falar/)
    const text = createFetchTransport(
      (async () => new Response('não é json', { status: 500 })) as typeof fetch,
    )
    expect(await text('https://x')).toEqual({ ok: false, status: 500, body: { raw: 'não é json' } })
  })
})

describe('regras puras', () => {
  it('chave de API', () => {
    expect(parseApiKey('  sk-abcdefgh  ')).toBe('sk-abcdefgh')
    expect(parseApiKey('')).toBeInstanceOf(AiError)
    expect(parseApiKey('sk com espaço')).toBeInstanceOf(AiError)
    expect(parseApiKey('curta')).toBeInstanceOf(AiError)
  })

  it('catálogo sem repetidos nem vazios; esconder segredo', () => {
    expect(
      normalizeModels([
        { id: ' a ', label: '' },
        { id: 'a', label: 'A' },
        { id: '', label: 'x' },
      ]),
    ).toEqual([{ id: 'a', label: 'a' }])
    expect(redact('chave sk-1 vazou sk-1', 'sk-1')).toBe('chave ••• vazou •••')
    expect(redact('nada', null)).toBe('nada')
  })

  it('imagens: formato, base64 inteiro, quantidade e tamanho', () => {
    const png = { mime: 'image/png' as const, data: 'QUJD' }
    expect(checkImages(undefined)).toBeNull()
    expect(checkImages([png])).toBeNull()
    expect(base64Bytes('QUJD')).toBe(3)
    expect(base64Bytes('QUI=')).toBe(2)
    expect(checkImages([{ mime: 'image/gif' as never, data: 'QUJD' }])?.message).toMatch(/JPG, PNG ou WebP/)
    expect(checkImages([png, { ...png, data: 'QUJ' }])?.message).toBe(
      'A imagem 2 não chegou inteira. Envie de novo.',
    )
    expect(checkImages([{ ...png, data: 'data:image/png;base64,QUJD' }])).toBeInstanceOf(AiError)
    expect(checkImages(Array.from({ length: 7 }, () => png))?.message).toMatch(/no máximo 6/)
    const big = { ...png, data: 'A'.repeat(Math.ceil((5 * 1024 * 1024) / 3) * 4 + 4) }
    expect(checkImages([big])).toMatchObject({ status: 413 })
  })
})
