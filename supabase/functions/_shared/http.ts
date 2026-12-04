const MAX_BODY_BYTES = 16 * 1024

export function jsonResponse(body: unknown, status: number, headers: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers, 'Content-Type': 'application/json' },
  })
}

/** Teto sugerido para um corpo que traz imagens para a IA (algumas imagens já reduzidas no navegador). */
export const IMAGE_BODY_BYTES = 12 * 1024 * 1024

/**
 * Lê o corpo JSON com limite de tamanho (16 KB por padrão; passe IMAGE_BODY_BYTES em funções que
 * recebem imagens). Devolve null se for grande demais ou inválido.
 */
export async function readJsonBody(
  req: Request,
  maxBytes = MAX_BODY_BYTES,
): Promise<Record<string, unknown> | null> {
  const declared = Number(req.headers.get('Content-Length') ?? 0)
  if (declared > maxBytes) return null
  const text = await req.text()
  if (new TextEncoder().encode(text).length > maxBytes) return null
  try {
    const parsed = JSON.parse(text)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null
  } catch {
    return null
  }
}
