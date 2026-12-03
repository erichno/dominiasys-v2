import './module-placeholder.css'
import { Alert } from '@/shared/ui'

export function ModulePlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <section className="module-placeholder">
      <h1>{title}</h1>
      <p>{description}</p>
      <Alert tone="info">Este módulo ainda será construído. A permissão de acesso já está ativa.</Alert>
    </section>
  )
}
