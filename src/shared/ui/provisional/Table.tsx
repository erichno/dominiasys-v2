import type { TableHTMLAttributes } from 'react'

export function Table({ className, ...rest }: TableHTMLAttributes<HTMLTableElement>) {
  return (
    <div className="ds-table-wrap">
      <table {...rest} className={['ds-table', className].filter(Boolean).join(' ')} />
    </div>
  )
}
