import type { HTMLAttributes } from 'react'

/** Folha de documento (proposta, contrato): fundo claro na tela e na impressão, sem o tema escuro do painel. */
export function Paper({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <article {...rest} className={['ds-paper', className].filter(Boolean).join(' ')} />
}
