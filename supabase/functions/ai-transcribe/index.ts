// Transcrição de áudio PARA TODA A APLICAÇÃO (qualquer pessoa ativa do painel).
//
// POST multipart/form-data { audio: arquivo, purpose?: '<feature>.<uso>' (padrão 'padrao'), language?: 'pt' }
//   → { text, provider, modelId }
//
// O uso precisa estar registrado (public.register_ai_purpose). Provedor e chave vêm da Central de IA
// (o do modelo do uso, se transcreve; senão OpenAI → Groq → Gemini). Cada chamada fica no consumo e
// respeita o freio do orçamento.
import { requireActiveUser } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { jsonResponse } from '../_shared/http.ts'
import { AiError, createAi } from '../_shared/ai/index.ts'
import { parseTranscription } from './rules.ts'

/** Limite do corpo: 25 MB de áudio + folga do multipart. */
const MAX_BODY_BYTES = 26 * 1024 * 1024

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requireActiveUser(req)
    if (!auth) return json({ error: 'Entre no painel para usar a transcrição.' }, 401)

    if (Number(req.headers.get('Content-Length') ?? 0) > MAX_BODY_BYTES) {
      return json({ error: 'O áudio passa de 25 MB. Envie um trecho menor.' }, 413)
    }
    const form = await req.formData().catch(() => null)
    if (!form) return json({ error: 'Envie o áudio como formulário (multipart).' }, 400)

    const command = await parseTranscription(form)
    if (command instanceof AiError) return json({ error: command.message }, command.status)

    const { data: registered } = await auth.admin
      .from('ai_purposes')
      .select('key')
      .eq('key', command.purpose)
      .maybeSingle()
    if (!registered) return json({ error: 'Este uso de IA não está registrado.' }, 404)

    const heard = await createAi(auth.admin).transcribe(
      { purpose: command.purpose, actorId: auth.userId },
      command.request,
    )
    return json({ text: heard.text, provider: heard.model.provider, modelId: heard.model.modelId })
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('ai-transcribe:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro interno. Tente de novo.' }, 500)
  }
})
