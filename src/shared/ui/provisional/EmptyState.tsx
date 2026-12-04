import type { ReactNode } from 'react'
import { Card } from './Card'

export function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <Card className="ds-empty">
      <h2>{title}</h2>
      {children && <p className="ds-muted">{children}</p>}
    </Card>
  )
}
