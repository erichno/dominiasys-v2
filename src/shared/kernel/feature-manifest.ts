import type { ComponentType, LazyExoticComponent } from 'react'

/**
 * Contrato de uma feature do painel. O manifest diz o que a feature entrega — itens de menu e
 * rotas — e o App monta menu e rotas a partir dele, sem listas fixas. Para incluir uma feature:
 * crie o manifest e acrescente-o em src/app/feature-registry.ts (e registre a permissão no banco).
 */
export interface FeatureNavItem {
  /** Caminho absoluto (ex.: "/painel/usuarios"). */
  to: string
  label: string
}

export interface FeatureRoute {
  /** Relativo a /painel (ex.: "usuarios", "clientes/:id"). */
  path: string
  component: LazyExoticComponent<ComponentType>
}

/**
 * Bloco que a feature oferece ao início do painel (só aparece para quem pode ver a feature):
 * `kpi` = faixa de números no topo; `pending` = "Precisa da sua atenção"; `side` = coluna lateral.
 */
export interface FeatureHomeBlock {
  id: string
  slot: 'kpi' | 'pending' | 'side'
  component: LazyExoticComponent<ComponentType>
}

export interface FeatureManifest {
  /** Chave da funcionalidade registrada em public.features (permissão). */
  key: string
  label: string
  description: string
  /** Título do grupo do menu onde os itens aparecem. */
  navGroup: string
  nav: FeatureNavItem[]
  routes: FeatureRoute[]
  /** Blocos do início do painel (opcional). */
  home?: FeatureHomeBlock[]
}

export const defineFeature = (manifest: FeatureManifest): FeatureManifest => manifest
