import { ColorSwatches } from './ColorSwatches'
import { BOARD_TYPE_LABELS, BOARD_TYPES, type BoardDraft, type BoardType } from '../domain/board'
import { SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Campos de um quadro — usados na criação (lista) e nas configurações (tela do quadro). */
export function BoardForm({
  draft,
  onChange,
}: {
  draft: BoardDraft
  onChange: (patch: Partial<BoardDraft>) => void
}) {
  return (
    <div className="bd-form">
      <TextField
        label="Nome"
        value={draft.title}
        maxLength={80}
        placeholder="Ex.: Roadmap do RodaHub"
        onChange={(event) => onChange({ title: event.target.value })}
      />
      <TextAreaField
        label="Descrição (opcional)"
        value={draft.description}
        maxLength={500}
        rows={2}
        onChange={(event) => onChange({ description: event.target.value })}
      />
      <SelectField
        label="Tipo"
        value={draft.type}
        hint="Só muda as colunas sugeridas na criação; dá para editar depois."
        onChange={(event) => onChange({ type: event.target.value as BoardType })}
      >
        {BOARD_TYPES.map((type) => (
          <option key={type} value={type}>
            {BOARD_TYPE_LABELS[type]}
          </option>
        ))}
      </SelectField>
      <ColorSwatches label="Cor" value={draft.color} onChange={(color) => onChange({ color })} />
      <TextField
        label="Link de acesso (opcional)"
        value={draft.accessLink ?? ''}
        placeholder="https://…"
        hint="Ex.: repositório, pasta compartilhada ou documento."
        onChange={(event) => onChange({ accessLink: event.target.value })}
      />
    </div>
  )
}
