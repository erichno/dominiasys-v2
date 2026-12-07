import { EMPTY_MILESTONE, type Milestone } from '../domain/schedule'
import { Button, TextAreaField, TextField } from '@/shared/ui'

/** Marcos do contrato: um bloco por etapa, com nome, o que se faz e o que se entrega. */
export function MilestonesEditor({
  milestones,
  onChange,
}: {
  milestones: Milestone[]
  onChange: (next: Milestone[]) => void
}) {
  const patch = (index: number, change: Partial<Milestone>) =>
    onChange(milestones.map((m, i) => (i === index ? { ...m, ...change } : m)))
  return (
    <section className="ct-section" aria-label="Marcos">
      <h3 className="ct-subtitle">Marcos de entrega</h3>
      <p className="ds-muted">O modelo usa os marcos nos anexos. Linhas em branco são ignoradas.</p>
      <ul className="ct-milestones">
        {milestones.map((milestone, index) => (
          <li key={index} className="ct-milestone">
            <div className="ct-milestone__head">
              <TextField
                label={`Marco ${index + 1} — nome`}
                value={milestone.name}
                maxLength={120}
                onChange={(e) => patch(index, { name: e.target.value })}
              />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover marco ${index + 1}`}
                onClick={() => onChange(milestones.filter((_, i) => i !== index))}
              >
                Remover
              </Button>
            </div>
            <TextAreaField
              label={`Marco ${index + 1} — o que será feito`}
              value={milestone.description}
              rows={2}
              onChange={(e) => patch(index, { description: e.target.value })}
            />
            <TextAreaField
              label={`Marco ${index + 1} — o que será entregue`}
              value={milestone.delivery}
              rows={2}
              onChange={(e) => patch(index, { delivery: e.target.value })}
            />
          </li>
        ))}
      </ul>
      <div className="ds-actions">
        <Button variant="ghost" onClick={() => onChange([...milestones, EMPTY_MILESTONE])}>
          Adicionar marco
        </Button>
      </div>
    </section>
  )
}
