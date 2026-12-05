import { PdfSourceTextReader } from './pdf-source-text-reader'
import { SupabaseTemplateSuggestionGateway } from './supabase-template-suggestion-gateway'
import { createTemplateAssistantUseCases, type TemplateAssistantServices } from '../application'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/** Liga os casos de uso aos adaptadores (Edge Function + pdf.js). Só a raiz de composição chama isto. */
export function createSupabaseTemplateAssistant(client: SupabaseClient): TemplateAssistantServices {
  return {
    assistant: createTemplateAssistantUseCases({
      gateway: new SupabaseTemplateSuggestionGateway(client),
      reader: new PdfSourceTextReader(),
    }),
  }
}
