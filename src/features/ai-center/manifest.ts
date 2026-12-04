import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Central de IA" no painel. A chave é a mesma de public.features (migration 20261206000000). */
export const aiCenterManifest = defineFeature({
  key: 'ia',
  label: 'Central de IA',
  description: 'Chaves dos provedores, modelos, prompts, consumo e preços da IA usada no sistema',
  navGroup: 'Administração',
  // Uma entrada no menu; as áreas ficam nas abas da própria Central.
  nav: [{ to: '/painel/ia/provedores', label: 'Central de IA' }],
  routes: [
    { path: 'ia/provedores', component: lazy(() => import('./presentation/ProvidersPage')) },
    { path: 'ia/modelos', component: lazy(() => import('./presentation/ModelsPage')) },
    { path: 'ia/prompts', component: lazy(() => import('./presentation/PromptsPage')) },
    { path: 'ia/consumo', component: lazy(() => import('./presentation/ConsumptionPage')) },
    { path: 'ia/precos', component: lazy(() => import('./presentation/PricesPage')) },
  ],
})
