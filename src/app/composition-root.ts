import type { AppConfig } from './config'
import type { AccessControlServices } from '@/features/access-control'
import { createSupabaseAccessControl } from '@/features/access-control/infrastructure'
import { prepareImageForAi, type AiCenterServices } from '@/features/ai-center'
import { createSupabaseAiCenter } from '@/features/ai-center/infrastructure'
import type { BoardsServices } from '@/features/boards'
import { createSupabaseBoards } from '@/features/boards/infrastructure'
import type { ClientsServices } from '@/features/clients'
import { createSupabaseClients } from '@/features/clients/infrastructure'
import type { CompanyServices } from '@/features/company'
import { createSupabaseCompany } from '@/features/company/infrastructure'
import type { ContractsServices } from '@/features/contracts'
import { createSupabaseContracts } from '@/features/contracts/infrastructure'
import type { FinanceApi } from '@/features/finance'
import { createSupabaseFinance } from '@/features/finance/infrastructure'
import type { NotificationsServices } from '@/features/notifications'
import { createSupabaseNotifications } from '@/features/notifications/infrastructure'
import type { ProposalsServices } from '@/features/proposals'
import { createSupabaseProposals } from '@/features/proposals/infrastructure'
import type { SiteAnalyticsServices } from '@/features/site-analytics'
import { createSupabaseSiteAnalytics } from '@/features/site-analytics/infrastructure'
import type { TemplateAssistantServices } from '@/features/template-assistant'
import { createSupabaseTemplateAssistant } from '@/features/template-assistant/infrastructure'
import { createSupabaseClient } from '@/shared/infrastructure/supabase-client'

export interface AppServices {
  readonly accessControl: AccessControlServices
  readonly aiCenter: AiCenterServices
  readonly boards: BoardsServices
  readonly clients: ClientsServices
  readonly proposals: ProposalsServices
  readonly contracts: ContractsServices
  readonly company: CompanyServices
  readonly templateAssistant: TemplateAssistantServices
  readonly notifications: NotificationsServices
  readonly finance: FinanceApi
  readonly siteAnalytics: SiteAnalyticsServices
}

/**
 * RAIZ DE COMPOSIÇÃO: o único lugar que conhece os adaptadores concretos (Supabase) e os liga aos
 * casos de uso. Trocar de Supabase por outro backend = reescrever só a infraestrutura e esta função.
 */
export function composeServices(config: AppConfig, appOrigin: string): AppServices {
  const client = createSupabaseClient(config.supabaseUrl, config.supabaseAnonKey)
  return {
    accessControl: createSupabaseAccessControl(client, appOrigin),
    aiCenter: createSupabaseAiCenter(client),
    boards: createSupabaseBoards(client),
    clients: createSupabaseClients(client),
    proposals: createSupabaseProposals(client),
    contracts: createSupabaseContracts(client),
    company: createSupabaseCompany(client),
    templateAssistant: createSupabaseTemplateAssistant(client),
    siteAnalytics: createSupabaseSiteAnalytics(client),
    notifications: createSupabaseNotifications(client),
    finance: createSupabaseFinance(client, async (file, maxSide) => {
      const image = await prepareImageForAi(file, { maxSide })
      if (!image.ok) throw new Error(image.error.message)
      return image.value
    }),
  }
}
