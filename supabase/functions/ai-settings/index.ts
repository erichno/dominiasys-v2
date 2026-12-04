// Central de IA — o que envolve a CHAVE do provedor (exige "ia" nível editar = superadmin).
//
// POST { action: 'connect', provider, apiKey }   → valida a chave no provedor, busca os modelos e guarda (Vault)
// POST { action: 'refresh', provider }           → busca de novo os modelos que a chave libera
// POST { action: 'disconnect', provider }        → apaga a chave e o catálogo do provedor
// POST { action: 'test', provider, modelId }     → pergunta curta ao modelo, para confirmar que responde
//      (+ withImage: true → manda uma imagem de teste, para confirmar que o modelo lê imagens)
//
// O resto (ler provedores/modelos, habilitar modelo, escolher o modelo de cada uso) o navegador faz direto
// no banco, com RLS. A chave NUNCA volta para o navegador (só os 4 últimos caracteres).
import { requirePerm, type AuthedCall } from '../_shared/auth.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { jsonResponse, readJsonBody } from '../_shared/http.ts'
import {
  AiError,
  createAi,
  normalizeModels,
  providerAdapters,
  type AiProviderId,
} from '../_shared/ai/index.ts'
import { parseCommand, TEST_IMAGE_REQUEST, TEST_REQUEST } from './rules.ts'

type Json = (body: unknown, status?: number) => Response

Deno.serve(async (req) => {
  const cors = corsHeaders(req.headers.get('Origin') ?? '')
  const json: Json = (body, status = 200) => jsonResponse(body, status, cors)

  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const auth = await requirePerm(req, 'ia', 2)
    if (!auth) return json({ error: 'Sem permissão. A Central de IA é exclusiva do superadmin.' }, 403)

    const body = await readJsonBody(req)
    if (!body) return json({ error: 'Requisição inválida ou grande demais.' }, 400)

    const command = parseCommand(body)
    if (command instanceof AiError) return json({ error: command.message }, command.status)

    switch (command.action) {
      case 'connect':
        return json(await syncCatalog(auth, command.provider, command.apiKey))
      case 'refresh':
        return json(await syncCatalog(auth, command.provider, null))
      case 'disconnect': {
        const { error } = await auth.admin.rpc('ai_disconnect_provider', {
          p_provider: command.provider,
          p_actor: auth.userId,
        })
        if (error) throw error
        return json({ ok: true })
      }
      case 'test': {
        const started = Date.now()
        const answer = await createAi(auth.admin).completeWith(
          command.model,
          { purpose: 'central_ia.teste', actorId: auth.userId },
          command.withImage ? TEST_IMAGE_REQUEST : TEST_REQUEST,
        )
        return json({ reply: answer.text.slice(0, 120), durationMs: Date.now() - started })
      }
    }
  } catch (error) {
    if (error instanceof AiError) return json({ error: error.message }, error.status)
    console.error('ai-settings:', error instanceof Error ? error.message : error)
    return json({ error: 'Erro interno. Tente de novo.' }, 500)
  }
})

/**
 * Busca no provedor os modelos que a chave libera e grava chave + catálogo numa transação.
 * `apiKey` null = só atualizar o catálogo com a chave já guardada. Chave recusada = nada é salvo.
 */
async function syncCatalog({ admin, userId }: AuthedCall, provider: AiProviderId, apiKey: string | null) {
  const key = apiKey ?? (await storedKey(admin, provider))
  const models = normalizeModels(await providerAdapters()[provider].listModels(key))
  if (models.length === 0) {
    throw new AiError('A chave foi aceita, mas o provedor não liberou nenhum modelo de texto para ela.', 422)
  }
  const { data, error } = await admin.rpc('ai_save_provider', {
    p_provider: provider,
    p_secret: apiKey,
    p_models: models,
    p_actor: userId,
  })
  if (error) throw error
  return { models: models.length, droppedPurposes: (data as string[] | null) ?? [] }
}

async function storedKey(admin: AuthedCall['admin'], provider: AiProviderId): Promise<string> {
  const { data, error } = await admin.rpc('ai_provider_key', { p_provider: provider })
  if (error) throw error
  if (typeof data !== 'string' || !data) {
    throw new AiError('Este provedor ainda não tem chave. Cadastre a chave primeiro.', 409)
  }
  return data
}
