// IA de Finanças pela Central de IA: a disponibilidade vem do banco (ai_available) e as chamadas passam pelas
// Edge Functions finance-ai (classificar extrato, analisar o ano) e finance-read-image (ler prints e PDFs).
import type {
  AiImage,
  ClassifyItem,
  ClassifyLineInput,
  FinanceAiGateway,
  ImageReadResponse,
} from '../application/ports'
import type { Insight, insightsPayload } from '../domain/annual'
import { invokeFunction } from '@/shared/infrastructure/edge-functions'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError } from '@/shared/kernel/result'

/** Usos de IA registrados na migration de Finanças (prompt editável na Central de IA). */
export const FINANCE_AI_PURPOSES = {
  classify: 'financas.classificar',
  insights: 'financas.analise',
  read: 'financas.leitura',
} as const

const UNREACHABLE = appError(
  'finance-ai-unreachable',
  'Não foi possível falar com a IA agora. Verifique a conexão e tente de novo.',
)

export class SupabaseFinanceAi implements FinanceAiGateway {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  private async available(purpose: string) {
    const { data, error } = await this.client.rpc('ai_available', { p_purpose: purpose })
    return !error && data === true
  }

  private async call<T>(name: string, body: Record<string, unknown>): Promise<T> {
    const result = await invokeFunction<T>(this.client, name, body, UNREACHABLE)
    if (!result.ok) throw new Error(result.error.message)
    return result.value
  }

  classifyAvailable() {
    return this.available(FINANCE_AI_PURPOSES.classify)
  }

  visionAvailable() {
    return this.available(FINANCE_AI_PURPOSES.read)
  }

  async classify(lines: ClassifyLineInput[]): Promise<ClassifyItem[]> {
    return (await this.call<{ items: ClassifyItem[] }>('finance-ai', { action: 'classify', lines })).items
  }

  insights(payload: ReturnType<typeof insightsPayload>, question: string) {
    return this.call<{ summary: string; insights: Insight[] }>('finance-ai', {
      action: 'insights',
      data: payload,
      question,
    })
  }

  readImages(images: AiImage[], mode: 'conta' | 'cartao', today: string) {
    return this.call<ImageReadResponse>('finance-read-image', { action: 'read', mode, images, today })
  }
}
