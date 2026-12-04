import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Contratos" no painel. A chave é a mesma de public.features (migration 20261205000000). */
export const contractsManifest = defineFeature({
  key: 'contratos',
  label: 'Contratos',
  description: 'Modelos de contrato e contratos dos clientes',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/contratos', label: 'Contratos' }],
  routes: [
    { path: 'contratos', component: lazy(() => import('./presentation/ContractsPage')) },
    { path: 'contratos/novo', component: lazy(() => import('./presentation/NewContractPage')) },
    { path: 'contratos/modelos', component: lazy(() => import('./presentation/TemplatesPage')) },
    { path: 'contratos/:id', component: lazy(() => import('./presentation/ContractPage')) },
  ],
})
