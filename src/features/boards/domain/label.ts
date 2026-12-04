export interface BoardLabel {
  readonly id: string
  readonly boardId: string
  readonly name: string
  readonly color: string
}

export interface ColorChoice {
  readonly value: string
  readonly name: string
}

/** Cores oferecidas para rótulos e quadros (tons da marca + semânticos), com nome para leitores de tela. */
export const COLOR_CHOICES: readonly ColorChoice[] = [
  { value: '#2563eb', name: 'Azul' },
  { value: '#38bdf8', name: 'Celeste' },
  { value: '#10b981', name: 'Verde' },
  { value: '#f59e0b', name: 'Âmbar' },
  { value: '#ef4444', name: 'Vermelho' },
  { value: '#a855f7', name: 'Roxo' },
]
