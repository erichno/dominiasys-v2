// IA PARA TODA A APLICAÇÃO — o único ponto que as Edge Functions usam.
//
//   const ai = createAi(auth.admin)
//   const { text } = await ai.complete({ purpose: 'propostas.resumo', actorId: auth.userId }, { user: textoDaProposta })
//   const { text: leitura } = await ai.complete({ purpose, actorId }, { user: 'Leia a Imagem 1.', images: [{ mime: 'image/jpeg', data }] })
//   const { text: fala } = await ai.transcribe({ purpose: 'reunioes.ata', actorId }, { audio, mime: 'audio/webm' })
//
// Quem chama escolhe só o USO (registrado com public.register_ai_purpose numa migration, com o prompt
// padrão). Provedor, modelo, chave, prompt (editável) e preço vêm da Central de IA; trocar qualquer um
// deles não muda nenhuma linha de quem usa. Cada chamada fica registrada com tokens e custo estimado, e
// o orçamento mensal pode bloquear chamadas. Erros chegam como AiError, com mensagem pronta para a tela.
//
// Arquitetura (hexagonal): domain.ts (regras puras) · ports.ts (portas) · gateway.ts (caso de uso) ·
// providers/ (adaptadores HTTP dos provedores) · supabase-store.ts (adaptador do banco) · este arquivo
// (composição para o Deno).
import type { SupabaseClient } from 'npm:@supabase/supabase-js@2'
import type { AiProviderId } from './domain.ts'
import { createAiGateway, type AiGateway } from './gateway.ts'
import { createFetchTransport } from './providers/http.ts'
import { createProviderAdapters } from './providers/index.ts'
import { SupabaseAiConfigStore, SupabaseUsageRecorder } from './supabase-store.ts'

export {
  AiError,
  AI_IMAGE_MIMES,
  AI_PROVIDER_IDS,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  DEFAULT_PURPOSE,
  isAiProviderId,
  isPurposeKey,
  normalizeModels,
  parseApiKey,
} from './domain.ts'
export { budgetRefusal, estimateCost } from './billing.ts'
export type {
  AiCallContext,
  AiImage,
  AiProviderId,
  CompletionRequest,
  CompletionResult,
  ModelInfo,
  ModelRef,
  TranscriptionRequest,
  TranscriptionResult,
} from './domain.ts'
export type { AiGateway } from './gateway.ts'

/** Só em ambiente local: `AI_MOCK_URL` aponta os provedores para um simulador (`<url>/<provedor>`). */
const mockBaseUrl = (id: AiProviderId): string | null => {
  const mock = Deno.env.get('AI_MOCK_URL')
  if (!mock) return null
  const base = `${mock.replace(/\/$/, '')}/${id}`
  return id === 'openai' || id === 'groq' || id === 'nvidia' ? `${base}/v1` : base
}

/** Adaptadores HTTP dos provedores (a Central de IA usa para validar chaves e buscar modelos). */
export const providerAdapters = () => createProviderAdapters(createFetchTransport(), mockBaseUrl)

/** Gateway de IA ligado ao banco. `admin` = cliente com a chave de serviço. */
export function createAi(admin: SupabaseClient): AiGateway {
  return createAiGateway({
    config: new SupabaseAiConfigStore(admin),
    usage: new SupabaseUsageRecorder(admin),
    providers: providerAdapters(),
  })
}
