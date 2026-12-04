import { useState } from 'react'
import { ColorSwatches } from './ColorSwatches'
import { COLOR_CHOICES, type BoardLabel } from '../domain/label'
import { Button, TextField } from '@/shared/ui'
import type { Result } from '@/shared/kernel/result'

/** Rótulos do card: liga/desliga os do quadro e permite criar um novo ali mesmo. */
export function LabelPicker({
  labels,
  selected,
  canEdit,
  onToggle,
  onCreate,
}: {
  labels: readonly BoardLabel[]
  selected: readonly string[]
  canEdit: boolean
  onToggle: (labelId: string) => void
  onCreate: (name: string, color: string) => Promise<Result<BoardLabel>>
}) {
  const [adding, setAdding] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(COLOR_CHOICES[0]?.value ?? '#2563eb')
  const [error, setError] = useState<string | null>(null)

  async function create() {
    const result = await onCreate(name, color)
    if (!result.ok) return setError(result.error.message)
    onToggle(result.value.id)
    setName('')
    setError(null)
    setAdding(false)
  }

  return (
    <div className="bd-field" role="group" aria-label="Rótulos">
      <span className="ds-field__label">Rótulos</span>
      <div className="bd-chips">
        {labels.map((label) => (
          <button
            key={label.id}
            type="button"
            className="bd-chip bd-chip--label"
            style={{ '--label-color': label.color } as React.CSSProperties}
            aria-pressed={selected.includes(label.id)}
            disabled={!canEdit}
            onClick={() => onToggle(label.id)}
          >
            {label.name}
          </button>
        ))}
        {canEdit && !adding && (
          <Button variant="ghost" size="sm" onClick={() => setAdding(true)}>
            Novo rótulo
          </Button>
        )}
      </div>
      {labels.length === 0 && !adding && <p className="ds-field__hint">Este quadro ainda não tem rótulos.</p>}
      {adding && (
        <div className="bd-inline-form">
          <TextField
            label="Nome do rótulo"
            value={name}
            maxLength={40}
            error={error}
            onChange={(e) => setName(e.target.value)}
          />
          <ColorSwatches label="Cor do rótulo" value={color} onChange={setColor} />
          <div className="bd-actions">
            <Button variant="ghost" size="sm" onClick={() => setAdding(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={() => void create()}>
              Criar rótulo
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
