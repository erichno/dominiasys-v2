import {
  SupabaseAiConsumptionRepository,
  SupabaseAiPricesRepository,
  SupabaseAiPromptsRepository,
} from './supabase-ai-console-repository'
import { SupabaseAiCenterRepository } from './supabase-ai-center-repository'
import {
  SupabaseAiAvailabilityGateway,
  SupabaseAiCredentialsGateway,
  SupabaseAiTranscriptionGateway,
} from './supabase-ai-gateways'
import {
  createAiAvailabilityUseCases,
  createAiCenterUseCases,
  createAiConsumptionUseCases,
  createAiPriceUseCases,
  createAiPromptUseCases,
  createAiTranscriptionUseCases,
  type AiCenterServices,
} from '../application'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Liga os casos de uso da Central de IA aos adaptadores Supabase. Só a raiz de composição chama isto. */
export function createSupabaseAiCenter(client: SupabaseClient): AiCenterServices {
  return {
    center: createAiCenterUseCases({
      repository: new SupabaseAiCenterRepository(client),
      credentials: new SupabaseAiCredentialsGateway(client),
    }),
    prompts: createAiPromptUseCases({ prompts: new SupabaseAiPromptsRepository(client) }),
    prices: createAiPriceUseCases({ prices: new SupabaseAiPricesRepository(client) }),
    consumption: createAiConsumptionUseCases({ consumption: new SupabaseAiConsumptionRepository(client) }),
    availability: createAiAvailabilityUseCases({ availability: new SupabaseAiAvailabilityGateway(client) }),
    transcription: createAiTranscriptionUseCases({
      transcription: new SupabaseAiTranscriptionGateway(client),
    }),
  }
}
