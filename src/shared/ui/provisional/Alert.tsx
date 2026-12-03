import type { ReactNode } from 'react'

interface AlertProps {
  tone?: 'info' | 'success' | 'warning' | 'danger'
  children: ReactNode
}

export function Alert({ tone = 'info', children }: AlertProps) {
  return (
    <div
      className={`ds-alert ds-alert--${tone}`}
      role={tone === 'danger' || tone === 'warning' ? 'alert' : 'status'}
    >
      {children}
    </div>
  )
}
