import { useState } from 'react'
import type { ProposalTemplateDraft } from '../domain/template'
import { PARAMS, VARIABLES } from '../domain/variables'
import { ImportFromDocument, type TemplateSuggestion } from '@/features/template-assistant'
import { Alert, Button, Card, TagLegend, TagTextArea, TextField } from '@/shared/ui'

const GROUPS = [...new Set(VARIABLES.map((variable) => variable.group))]

/** Formulário do modelo, com o catálogo de variáveis (clique para inserir no cursor). */
export function TemplateEditor({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  onUseStarter,
}: {
  initial: ProposalTemplateDraft
  submitLabel: string
  onSubmit: (draft: ProposalTemplateDraft) => Promise<string | null>
  onCancel: () => void
  onUseStarter?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [cursor, setCursor] = useState(initial.body.length)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [highlight, setHighlight] = useState(false)
  const set = (patch: Partial<ProposalTemplateDraft>) => setDraft((current) => ({ ...current, ...patch }))

  function insert(key: string) {
    const token = `{{${key}}}`
    setDraft((current) => ({
      ...current,
      body: current.body.slice(0, cursor) + token + current.body.slice(cursor),
    }))
    setCursor(cursor + token.length)
  }

  /** A IA montou o modelo: entra no editor (e o nome/descrição só se ainda estiverem em branco), com as marcações em destaque. */
  function applySuggestion(suggestion: TemplateSuggestion) {
    setDraft((current) => ({
      ...current,
      body: suggestion.body,
      name: current.name.trim() === '' ? suggestion.name : current.name,
      description: current.description.trim() === '' ? suggestion.description : current.description,
    }))
    setCursor(suggestion.body.length)
    setHighlight(true)
  }

  async function submit() {
    setSaving(true)
    setError(null)
    const problem = await onSubmit(draft)
    setSaving(false)
    if (problem) setError(problem)
  }

  return (
    <Card className="pr-section">
      <h2>{submitLabel === 'Criar modelo' ? 'Novo modelo' : 'Editar modelo'}</h2>
      <div className="ds-form-grid">
        <TextField
          label="Nome do modelo"
          value={draft.name}
          maxLength={120}
          onChange={(e) => set({ name: e.target.value })}
        />
        <TextField
          label="Descrição (opcional)"
          value={draft.description}
          maxLength={500}
          onChange={(e) => set({ description: e.target.value })}
        />
      </div>
      <label className="ds-check">
        <input type="checkbox" checked={draft.active} onChange={(e) => set({ active: e.target.checked })} />
        Modelo ativo (aparece ao montar propostas)
      </label>

      <div className="pr-variables" aria-label="Variáveis disponíveis">
        <p className="ds-muted">Clique para inserir a variável onde está o cursor:</p>
        {GROUPS.map((group) => (
          <div key={group} className="pr-variables__group">
            <strong>{group}</strong>
            <div className="pr-variables__chips">
              {VARIABLES.filter((variable) => variable.group === group).map((variable) => (
                <button
                  key={variable.key}
                  type="button"
                  className="pr-chip"
                  title={variable.label}
                  onClick={() => insert(variable.key)}
                >
                  {variable.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      <ImportFromDocument
        kind="proposta"
        catalog={VARIABLES}
        params={PARAMS}
        hasContent={draft.body.trim() !== ''}
        onApply={applySuggestion}
      />

      <div className="ds-actions">
        <Button
          variant="secondary"
          size="sm"
          aria-pressed={highlight}
          disabled={draft.body.trim() === ''}
          onClick={() => setHighlight((on) => !on)}
        >
          {highlight ? 'Ocultar destaques' : 'Destacar marcações'}
        </Button>
      </div>
      {highlight && <TagLegend text={draft.body} catalog={VARIABLES} params={PARAMS} />}
      <TagTextArea
        label="Texto do modelo"
        value={draft.body}
        rows={20}
        catalog={VARIABLES}
        params={PARAMS}
        highlight={highlight}
        hint="Linha com “# ” vira título de seção; “- ” vira item de lista; **negrito**. Use [preencher: …] onde o dado for manual."
        onChange={(e) => {
          set({ body: e.target.value })
          setCursor(e.target.selectionStart)
        }}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
        {onUseStarter && draft.body.trim() === '' && (
          <Button variant="ghost" onClick={onUseStarter}>
            Partir do modelo pronto
          </Button>
        )}
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={() => void submit()} loading={saving}>
          {submitLabel}
        </Button>
      </div>
    </Card>
  )
}
