export type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type Size = 'md' | 'sm'

/** Classes do botão para outros elementos (ex.: <Link> do roteador ou <a>) ficarem idênticos a um <Button>. */
export const buttonClassName = (variant: Variant = 'primary', size: Size = 'md', extra?: string) =>
  ['ds-button', `ds-button--${variant}`, `ds-button--${size}`, extra].filter(Boolean).join(' ')
