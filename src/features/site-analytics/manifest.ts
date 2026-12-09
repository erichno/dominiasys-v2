import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Acessos" no painel. A chave é a mesma de public.features (migration 20261217000000). */
export const siteAnalyticsManifest = defineFeature({
  key: 'acessos',
  label: 'Acessos',
  description: 'Visitas ao site, de onde vêm, aparelhos e contatos gerados',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/acessos', label: 'Acessos' }],
  routes: [{ path: 'acessos', component: lazy(() => import('./presentation/AccessPage')) }],
})
