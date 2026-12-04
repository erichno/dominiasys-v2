import { initials, type Person } from '../domain/person'

/** Escolha dos responsáveis de um card: uma pastilha por pessoa, que liga e desliga. */
export function AssigneePicker({
  people,
  value,
  onChange,
  disabled,
}: {
  people: readonly Person[]
  value: readonly string[]
  onChange: (ids: string[]) => void
  disabled?: boolean
}) {
  // Quem já é responsável mas deixou de ter acesso aos quadros continua visível (para poder ser tirado).
  const listed: Person[] = [
    ...people.filter((person) => person.fullName || value.includes(person.id)),
    ...value
      .filter((id) => !people.some((person) => person.id === id))
      .map((id) => ({ id, fullName: 'Sem acesso', role: '' })),
  ]
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((other) => other !== id) : [...value, id])

  return (
    <div className="bd-field" role="group" aria-label="Responsáveis">
      <span className="ds-field__label">Responsáveis</span>
      <div className="bd-chips">
        {listed.map((person) => (
          <button
            key={person.id}
            type="button"
            className="bd-chip"
            aria-pressed={value.includes(person.id)}
            disabled={disabled}
            onClick={() => toggle(person.id)}
          >
            <span className="bd-avatar" aria-hidden="true">
              {initials(person.fullName)}
            </span>
            {person.fullName ?? '—'}
          </button>
        ))}
      </div>
      {value.length === 0 && <p className="ds-field__hint">Sem responsável.</p>}
    </div>
  )
}
