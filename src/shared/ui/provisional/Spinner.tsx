export function Spinner({ label = 'Carregando…' }: { label?: string }) {
  return (
    <div className="ds-spinner" role="status">
      <span className="ds-spinner__dot" aria-hidden="true" />
      <span>{label}</span>
    </div>
  )
}
