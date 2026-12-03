/** Chave de uma funcionalidade (linha de `public.features`, ex.: "usuarios"). */
export type FeatureKey = string

/** Metadados de uma funcionalidade, como o banco os entrega. */
export interface FeatureInfo {
  readonly key: FeatureKey
  readonly label: string
  readonly hint: string
  readonly position: number
  /** Só o superadmin acessa, mesmo com ajuste individual. */
  readonly superadminOnly: boolean
}
