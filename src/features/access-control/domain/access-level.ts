/** Nível de acesso a uma funcionalidade: 0 = sem acesso, 1 = ver, 2 = editar. */
export type AccessLevel = 0 | 1 | 2

export const ACCESS_LEVEL_NAMES = ['none', 'view', 'edit'] as const
export type AccessLevelName = (typeof ACCESS_LEVEL_NAMES)[number]

export const ACCESS_LEVEL_LABELS: Readonly<Record<AccessLevelName, string>> = {
  none: 'Sem acesso',
  view: 'Ver',
  edit: 'Editar',
}

const LEVEL_BY_NAME: Readonly<Record<AccessLevelName, AccessLevel>> = { none: 0, view: 1, edit: 2 }

export const levelOfName = (name: AccessLevelName): AccessLevel => LEVEL_BY_NAME[name]
export const nameOfLevel = (level: AccessLevel): AccessLevelName => ACCESS_LEVEL_NAMES[level]

/** Aceita só 0, 1 ou 2 (o que vem do banco/rede não é confiável); qualquer outra coisa vira "sem acesso". */
export const toAccessLevel = (value: unknown): AccessLevel => (value === 1 || value === 2 ? value : 0)
