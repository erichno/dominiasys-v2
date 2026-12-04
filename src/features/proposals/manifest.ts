import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Propostas" no painel. A chave é a mesma de public.features (migration 20261205000000). */
export const proposalsManifest = defineFeature({
  key: 'propostas',
  label: 'Propostas',
  description: 'Propostas comerciais por linha de negócio',
  navGroup: 'Comercial',
  nav: [{ to: '/painel/propostas', label: 'Propostas' }],
  routes: [
    { path: 'propostas', component: lazy(() => import('./presentation/ProposalsPage')) },
    { path: 'propostas/nova', component: lazy(() => import('./presentation/ProposalPage')) },
    { path: 'propostas/modelos', component: lazy(() => import('./presentation/TemplatesPage')) },
    { path: 'propostas/:id', component: lazy(() => import('./presentation/ProposalPage')) },
  ],
})
