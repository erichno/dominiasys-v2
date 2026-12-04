// Os provedores atrás da mesma interface (ProviderAdapter). Para incluir um provedor: escreva o
// adaptador (ou reuse openAiCompatible), acrescente-o aqui e em AI_PROVIDER_IDS (domain.ts) e cadastre
// a linha em public.ai_providers numa migration.
import type { AiProviderId } from '../domain.ts'
import type { HttpTransport, ProviderAdapters } from '../ports.ts'
import { anthropic } from './anthropic.ts'
import { gemini } from './gemini.ts'
import { openAiCompatible } from './openai-compatible.ts'

/** `baseUrl` troca o endereço de um provedor (simulador em teste local). */
export function createProviderAdapters(
  http: HttpTransport,
  baseUrl: (id: AiProviderId) => string | null = () => null,
): ProviderAdapters {
  return {
    anthropic: anthropic(http, baseUrl('anthropic') ?? undefined),
    gemini: gemini(http, baseUrl('gemini') ?? undefined),
    openai: openAiCompatible(http, {
      id: 'openai',
      baseUrl: baseUrl('openai') ?? 'https://api.openai.com/v1',
      tokenParam: 'max_completion_tokens',
      skip: /embed|whisper|tts|dall-e|moderation|image|audio|realtime|transcribe|davinci|babbage|search|sora|computer-use|codex/i,
      transcribeModel: 'gpt-4o-mini-transcribe',
    }),
    groq: openAiCompatible(http, {
      id: 'groq',
      baseUrl: baseUrl('groq') ?? 'https://api.groq.com/openai/v1',
      tokenParam: 'max_tokens',
      skip: /whisper|guard|tts|playai|embed|orpheus/i,
      transcribeModel: 'whisper-large-v3-turbo',
    }),
    nvidia: openAiCompatible(http, {
      id: 'nvidia',
      baseUrl: baseUrl('nvidia') ?? 'https://integrate.api.nvidia.com/v1',
      tokenParam: 'max_tokens',
      skip: /embed|rerank|retriev|guard|safety|parakeet|riva|diffusion|sdxl|cosmos|clip|deplot|reward|bge-|e5-|nv-ingest|calibration/i,
    }),
  }
}
