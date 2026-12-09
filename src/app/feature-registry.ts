import { accessControlManifest } from '@/features/access-control'
import { aiCenterManifest } from '@/features/ai-center'
import { boardsManifest } from '@/features/boards'
import { clientsManifest } from '@/features/clients'
import { companyManifest } from '@/features/company'
import { contractsManifest } from '@/features/contracts'
import { financeManifest } from '@/features/finance'
import { proposalsManifest } from '@/features/proposals'
import { siteAnalyticsManifest } from '@/features/site-analytics'
import { businessLineManifests } from '@/features/business-lines'
import type { FeatureManifest } from '@/shared/kernel/feature-manifest'

/**
 * Registro das features do painel. Menu, dashboard e rotas se montam a partir daqui.
 * Para incluir uma feature: crie o manifest dela e acrescente-o abaixo — e registre a permissão no
 * banco numa migration (`select public.register_feature(...)`), nunca reescrevendo as anteriores.
 */
export const featureManifests: readonly FeatureManifest[] = [
  boardsManifest,
  clientsManifest,
  proposalsManifest,
  contractsManifest,
  companyManifest,
  financeManifest,
  siteAnalyticsManifest,
  ...businessLineManifests,
  accessControlManifest,
  aiCenterManifest,
]
