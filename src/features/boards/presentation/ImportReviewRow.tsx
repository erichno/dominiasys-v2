import { AssigneePicker } from './AssigneePicker'
import type { ImportRow } from './import-rows'
import type { BoardColumn } from '../domain/column'
import { PRIORITIES, PRIORITY_LABELS, type CardPriority } from '../domain/card'
import type { Person } from '../domain/person'
import { Button, SelectField, TextAreaField, TextField } from '@/shared/ui'

/** Um item da revisão do "Importar lista": a pessoa corrige tudo antes de criar. */
export function ImportReviewRow({
  row,
  index,
  columns,
  people,
  titleMissing,
  onChange,
  onRemove,
}: {
  row: ImportRow
  index: number
  columns: readonly BoardColumn[]
  people: readonly Person[]
  titleMissing: boolean
  onChange: (changes: Partial<ImportRow>) => void
  onRemove: () => void
}) {
  return (
    <li className="bd-import__row" data-off={!row.include || undefined}>
      <div className="bd-import__top">
        <label className="ds-check">
          <input
            type="checkbox"
            checked={row.include}
            aria-label={`Criar o card ${index + 1}`}
            onChange={(event) => onChange({ include: event.target.checked })}
          />
        </label>
        <TextField
          label={`Título do card ${index + 1}`}
          value={row.title}
          maxLength={200}
          error={titleMissing ? 'Dê um título a este card.' : null}
          onChange={(event) => onChange({ title: event.target.value })}
        />
        <Button variant="ghost" size="sm" aria-label={`Remover o item ${index + 1}`} onClick={onRemove}>
          Remover
        </Button>
      </div>
      <TextAreaField
        label={`Descrição do card ${index + 1}`}
        rows={2}
        value={row.description}
        onChange={(event) => onChange({ description: event.target.value })}
      />
      <div className="bd-import__grid">
        <SelectField
          label="Prioridade"
          value={row.priority}
          onChange={(event) => onChange({ priority: event.target.value as CardPriority })}
        >
          {PRIORITIES.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_LABELS[priority]}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Coluna"
          value={row.columnId}
          onChange={(event) => onChange({ columnId: event.target.value })}
        >
          {columns.map((column) => (
            <option key={column.id} value={column.id}>
              {column.title}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Prazo"
          type="date"
          value={row.dueDate ?? ''}
          onChange={(event) => onChange({ dueDate: event.target.value || null })}
        />
      </div>
      <AssigneePicker
        people={people}
        value={row.assigneeIds}
        onChange={(assigneeIds) => onChange({ assigneeIds })}
      />
      {row.assigneeNotes.length > 0 && row.assigneeIds.length > 0 && (
        <p className="bd-import__note">
          Responsável reconhecido pelo nome: {row.assigneeNotes.join('; ')}. Confira.
        </p>
      )}
      {row.assigneeHints.map((hint) => (
        <p key={hint} className="bd-import__note bd-import__note--warn">
          “{hint}” aparece no texto, mas não deu para saber quem é entre as pessoas do quadro. Escolha o
          responsável acima ou deixe sem.
        </p>
      ))}
      {row.duplicateOf !== null && (
        <p className="bd-import__note bd-import__note--warn">
          Parece a mesma pendência do card #{row.duplicateOf}, que já existe
          {row.include ? '' : ' — por isso veio desmarcada'}. Marque se quiser criar mesmo assim.
        </p>
      )}
      {row.source && <p className="bd-import__note">Do texto: “{row.source}”</p>}
    </li>
  )
}
