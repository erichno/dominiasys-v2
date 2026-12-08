import { BrowserDocumentReader } from './browser-document-reader'
import { SupabaseFinanceAi } from './supabase-finance-ai'
import { SupabaseFinanceRepository } from './supabase-finance-repository'
import { noProductCatalog, noReceipts } from './unavailable-sources'
import { createFinanceApi, type FinanceApi } from '../application/finance-api'
import type { AiImage } from '../application/ports'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'

/**
 * Liga os casos de uso de Finanças aos adaptadores. Só a raiz de composição chama isto. `prepareImage` reduz e
 * codifica uma imagem para a IA (a Central de IA oferece um pronto: prepareImageForAi).
 */
export function createSupabaseFinance(
  client: SupabaseClient,
  prepareImage: (file: File, maxSide: number) => Promise<AiImage>,
): FinanceApi {
  return createFinanceApi({
    repository: new SupabaseFinanceRepository(client),
    receipts: noReceipts,
    catalog: noProductCatalog,
    ai: new SupabaseFinanceAi(client),
    documents: new BrowserDocumentReader(prepareImage),
  })
}
