import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Dados da empresa" no painel. A chave é a mesma de public.features (migration 20261206000000). */
export const companyManifest = defineFeature({
  key: 'empresa',
  label: 'Dados da empresa',
  description: 'Dados da Domínia usados em propostas e contratos',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/empresa', label: 'Dados da empresa' }],
  routes: [{ path: 'empresa', component: lazy(() => import('./presentation/CompanyPage')) }],
})
