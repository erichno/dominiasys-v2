import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Central de IA" no painel. A chave é a mesma de public.features (migration 20261206000000). */
export const aiCenterManifest = defineFeature({
  key: 'ia',
  label: 'Central de IA',
  description: 'Chaves dos provedores e modelos de IA usados no sistema',
  navGroup: 'Administração',
  nav: [
    { to: '/painel/ia/provedores', label: 'IA: provedores e chaves' },
    { to: '/painel/ia/modelos', label: 'IA: modelos' },
  ],
  routes: [
    { path: 'ia/provedores', component: lazy(() => import('./presentation/ProvidersPage')) },
    { path: 'ia/modelos', component: lazy(() => import('./presentation/ModelsPage')) },
  ],
})
