import { createElement, lazy } from 'react'
import { ModulePlaceholder } from './ModulePlaceholder'
import { defineFeature, type FeatureManifest } from '@/shared/kernel/feature-manifest'

/**
 * As quatro linhas de negócio da Domínia (Apresentação Comercial). Hoje só mostram um placeholder:
 * quando uma delas ganhar telas de verdade, ela vira o próprio pacote em src/features/<chave>/ com
 * seu manifest, e sai desta lista. A permissão de cada uma já existe no banco (migration 20261203000200).
 */
const LINES = [
  {
    key: 'consulting',
    label: 'Consulting',
    description: 'Clareza antes de investir: diagnósticos, prioridades e da ideia ao MVP.',
  },
  {
    key: 'solutions',
    label: 'Solutions',
    description: 'Soluções feitas para a realidade do cliente: software sob medida, IA e automações.',
  },
  {
    key: 'academy',
    label: 'Academy',
    description: 'Conhecimento que vira resultado: treinamentos de IA aplicada e carreira.',
  },
  {
    key: 'products',
    label: 'Products',
    description: 'Produtos digitais próprios para novos mercados (ex.: RodaHub, em validação).',
  },
] as const

export const businessLineManifests: FeatureManifest[] = LINES.map((line) =>
  defineFeature({
    key: line.key,
    label: line.label,
    description: line.description,
    navGroup: 'Negócio',
    nav: [{ to: `/painel/${line.key}`, label: line.label }],
    routes: [
      {
        path: line.key,
        component: lazy(async () => ({
          default: () =>
            createElement(ModulePlaceholder, { title: line.label, description: line.description }),
        })),
      },
    ],
  }),
)
