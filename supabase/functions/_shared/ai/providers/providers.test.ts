import { AiError, normalizeModels, parseApiKey, redact } from '../domain.ts'
import type { HttpRequest, HttpResponse, HttpTransport } from '../ports.ts'
import { createFetchTransport, explainFailure } from './http.ts'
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
})
