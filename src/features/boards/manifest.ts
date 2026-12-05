import { lazy } from 'react'
import { defineFeature } from '@/shared/kernel/feature-manifest'

/** "Quadros" no painel. A chave é a mesma de public.features (migration 20261204000000). */
export const boardsManifest = defineFeature({
  key: 'quadros',
  label: 'Quadros',
  description: 'Kanban e Scrum para organizar o trabalho da equipe',
  navGroup: 'Trabalho',
  nav: [{ to: '/painel/quadros', label: 'Quadros' }],
  routes: [
    { path: 'quadros', component: lazy(() => import('./presentation/BoardsPage')) },
    { path: 'quadros/todos', component: lazy(() => import('./presentation/AllCardsPage')) },
    { path: 'quadros/:id', component: lazy(() => import('./presentation/BoardPage')) },
  ],
})
