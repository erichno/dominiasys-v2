// Transporte HTTP dos provedores e tradução de erros para mensagens de tela.
import { AiError, redact } from '../domain.ts'
import type { HttpRequest, HttpResponse, HttpTransport } from '../ports.ts'

/** Lê um caminho de um JSON desconhecido sem `any`: pick(body, 'usage', 'input_tokens'). */
export function pick(value: unknown, ...path: (string | number)[]): unknown {
  let current: unknown = value
  for (const key of path) {
    if (current === null || typeof current !== 'object') return undefined
    current = (current as Record<string | number, unknown>)[key]
  }
  return current
}

export const asArray = (value: unknown): unknown[] => (Array.isArray(value) ? value : [])
export const asString = (value: unknown): string => (typeof value === 'string' ? value : '')
export const asCount = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.round(value) : null

/** Transporte real: fetch com tempo limite; nunca deixa a chave escapar em erro. */
export function createFetchTransport(fetchImpl: typeof fetch = fetch): HttpTransport {
  return async (url: string, request: HttpRequest = {}): Promise<HttpResponse> => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), request.timeoutMs ?? 20_000)
    try {
      const response = await fetchImpl(url, {
        method: request.method ?? 'GET',
        headers:
          request.body === undefined
            ? request.headers
            : { 'Content-Type': 'application/json', ...request.headers },
        body: request.form ?? (request.body === undefined ? undefined : JSON.stringify(request.body)),
        signal: controller.signal,
      })
      const text = await response.text()
      let body: unknown = null
      try {
        body = text ? JSON.parse(text) : null
      } catch {
        body = { raw: text.slice(0, 300) }
      }
      return { ok: response.ok, status: response.status, body }
    } catch (error) {
      const timedOut = error instanceof Error && error.name === 'AbortError'
      throw new AiError(
        timedOut
          ? 'O provedor demorou demais para responder. Tente de novo.'
          : 'Não foi possível falar com o provedor. Verifique a conexão e tente de novo.',
        504,
      )
    } finally {
      clearTimeout(timer)
    }
  }
}

/** Mensagem em português para a resposta de erro de um provedor (sem nunca incluir a chave). */
export function explainFailure(status: number, body: unknown, apiKey?: string): AiError {
  const raw =
    asString(pick(body, 'error', 'message')) ||
    asString(pick(body, 'message')) ||
    asString(pick(body, 'error')) ||
    asString(pick(body, 'raw'))
  const detail = redact(raw, apiKey).replace(/\s+/g, ' ').trim().slice(0, 160)
  if (
    status === 401 ||
    status === 403 ||
    /api key not valid|invalid api key|incorrect api key|unauthorized/i.test(raw)
  ) {
    return new AiError(
      'O provedor recusou a chave. Confira se ela está correta, ativa e com permissão de uso.',
      422,
    )
  }
  if (status === 402) return new AiError('A conta do provedor está sem saldo ou com cobrança pendente.', 402)
  if (status === 404) {
    return new AiError('Modelo não encontrado no provedor. Atualize o catálogo e escolha outro modelo.', 404)
  }
  if (status === 429) {
    return new AiError(
      'O provedor limitou o uso (muitas chamadas ou cota esgotada). Tente de novo em instantes.',
      429,
    )
  }
  if (status >= 500) return new AiError('O provedor está instável agora. Tente de novo em instantes.', 502)
  return new AiError(`O provedor recusou o pedido${detail ? `: ${detail}` : '.'}`, 400)
}

/** Resposta sem texto é erro (melhor que seguir com nada). */
export function nonEmpty(text: string): string {
  const trimmed = text.trim()
  if (!trimmed) throw new AiError('O modelo não devolveu texto. Tente de novo ou escolha outro modelo.', 502)
  return trimmed
}

export const TRUNCATED =
  'O modelo atingiu o limite de resposta. Peça algo mais curto ou escolha outro modelo.'

/** Base64 de bytes (Gemini recebe o áudio embutido no JSON). Em blocos, para não estourar a pilha. */
export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

/** Extensão de arquivo a partir do tipo (as APIs de transcrição olham o nome do arquivo). */
export const audioFileName = (mime: string) =>
  `audio.${(mime.split('/')[1] ?? 'wav').replace(/;.*/, '').replace('mpeg', 'mp3') || 'wav'}`
