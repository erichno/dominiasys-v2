import { COLOR_CHOICES } from '../domain/label'

/** Escolha de uma cor entre as da marca. */
export function ColorSwatches({
  label,
  value,
  onChange,
  disabled,
}: {
  label: string
  value: string
  onChange: (color: string) => void
  disabled?: boolean
}) {
  return (
    <div className="bd-field" role="group" aria-label={label}>
      <span className="ds-field__label">{label}</span>
      <div className="bd-swatches">
        {COLOR_CHOICES.map((choice) => (
          <button
            key={choice.value}
            type="button"
            className="bd-swatch"
            style={{ background: choice.value }}
            aria-label={choice.name}
            aria-pressed={choice.value === value.toLowerCase()}
            disabled={disabled}
            onClick={() => onChange(choice.value)}
          />
        ))}
      </div>
    </div>
  )
}
