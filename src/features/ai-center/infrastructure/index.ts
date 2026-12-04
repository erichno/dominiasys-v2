import { SupabaseAiCenterRepository } from './supabase-ai-center-repository'
import { SupabaseAiAvailabilityGateway, SupabaseAiCredentialsGateway } from './supabase-ai-gateways'
import { createAiAvailabilityUseCases, createAiCenterUseCases, type AiCenterServices } from '../application'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Liga os casos de uso da Central de IA aos adaptadores Supabase. Só a raiz de composição chama isto. */
export function createSupabaseAiCenter(client: SupabaseClient): AiCenterServices {
  return {
    center: createAiCenterUseCases({
      repository: new SupabaseAiCenterRepository(client),
      credentials: new SupabaseAiCredentialsGateway(client),
    }),
    availability: createAiAvailabilityUseCases({ availability: new SupabaseAiAvailabilityGateway(client) }),
  }
}
