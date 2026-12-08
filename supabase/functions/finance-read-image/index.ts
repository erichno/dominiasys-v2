// Finanças · leitura de prints de extrato e fatura (e páginas de PDF) por IA com visão, pela Central de IA.
//
// POST { action: 'read', mode: 'conta'|'cartao', images: [{ mime, data }] (até 3), today?: 'AAAA-MM-DD' }
//   → { lines, dayBalances, dueDate, invoiceTotal, note }                       uso 'financas.leitura'
//
// A IA só lê: nada é gravado aqui. O painel mostra as linhas para a pessoa conferir antes de importar, e ainda
// confere o sentido (entrada/saída) pelo "Saldo do dia" quando o print o mostra. O modelo do uso precisa ler
// imagens (botão "Testar imagem" na Central). Permissão: Finanças nível editar. Até 40 leituras por hora.
import { requirePerm } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { IMAGE_BODY_BYTES, jsonResponse, readJsonBody } from '../_shared/http.ts'
import { parseJson } from '../_shared/json.ts'
import { AiError, createAi } from '../_shared/ai/index.ts'
import { parseReadCommand, readUserMessage, sanitizeRead } from './rules.ts'

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json = (body: unknown, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'financas', 2)
    if (!auth) return json({ error: 'Sem permissão para importar em Finanças.' }, 403)
    const body = await readJsonBody(req, IMAGE_BODY_BYTES)
    if (!body)
      return json({ error: 'A imagem passou do tamanho aceito. Envie menos prints de uma vez.' }, 413)
    if (body.action !== 'read') return json({ error: 'Ação desconhecida.' }, 400)

    // Hoje em Brasília (UTC−3), para conferir a data que o navegador mandou.
    const serverToday = new Date(Date.now() - 3 * 3600_000).toISOString().slice(0, 10)
    const command = parseReadCommand(body, serverToday)
    if (typeof command === 'string') return json({ error: command }, 400)

    const { data: allowed } = await auth.admin.rpc('rate_hit', {
      p_key: `finance-read-image:${auth.userId}`,
      p_max: 40,
      p_seconds: 3600,
    })
    if (allowed !== true)
      return json(
        { error: 'Muitas leituras na última hora. Aguarde um pouco ou cole o texto do extrato.' },
        429,
      )

    const ai = createAi(auth.admin)
    const ask = (extra = '') =>
      ai.complete(
        { purpose: 'financas.leitura', actorId: auth.userId },
        {
          user: readUserMessage(command) + extra,
          images: command.images,
          maxTokens: 8000,
          timeoutMs: 90_000,
        },
      )
    let result = await ask()
    let parsed: unknown
    try {
      parsed = parseJson(result.text)
    } catch {
      result = await ask(
        '\n\nSua resposta anterior não era um JSON válido. Responda SOMENTE com o objeto JSON do formato pedido.',
      )
      try {
        parsed = parseJson(result.text)
      } catch {
        return json({ error: 'A IA devolveu uma resposta que não consegui ler. Tente de novo.' }, 422)
      }
    }
    return json(sanitizeRead(parsed, command.mode, command.today))
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('finance-read-image:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro inesperado ao ler a imagem. Tente de novo.' }, 500)
  }
})
