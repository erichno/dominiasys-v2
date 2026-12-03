// CORS: só as origens do app (ALLOWED_ORIGINS, separadas por vírgula) podem chamar a função do navegador.
const DEFAULT_ORIGINS = ['http://localhost:5173', 'http://127.0.0.1:5173']

export function allowedOrigins(): string[] {
  const configured = Deno.env.get('ALLOWED_ORIGINS')
  return configured
    ? configured
        .split(',')
        .map((o) => o.trim())
        .filter(Boolean)
    : DEFAULT_ORIGINS
}

export function corsHeaders(origin: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  }
  if (allowedOrigins().includes(origin)) headers['Access-Control-Allow-Origin'] = origin
  return headers
}
