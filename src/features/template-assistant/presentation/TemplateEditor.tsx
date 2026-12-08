import { useState } from 'react'
import { ImportFromDocument } from './ImportFromDocument'
import type { DocumentKind, TemplateSuggestion } from '../domain/template-assistant'
import type { ParamDef, VariableDef } from '@/shared/kernel/template'
import { Alert, Button, Card, TagLegend, TagTextArea, TextField } from '@/shared/ui'

/** O que o editor altera num modelo; contratos e propostas têm o mesmo formato. */
export interface TemplateEditorDraft {
  readonly name: string
  readonly description: string
  readonly body: string
  readonly active: boolean
}

export interface TemplateEditorProps<D extends TemplateEditorDraft, S extends { readonly name: string }> {
  kind: DocumentKind
  /** Variáveis e parâmetros que o tipo de documento aceita (catálogo clicável + destaque). */
  catalog: readonly VariableDef[]
  params: readonly ParamDef[]
  initial: D
  submitLabel: string
  /** Devolve a mensagem de problema, ou `null` quando salvou. */
  onSubmit: (draft: D) => Promise<string | null>
  onCancel: () => void
  activeLabel: string
  textHint: string
  rows?: number
  /** Textos prontos oferecidos enquanto o modelo está em branco. */
  starters?: readonly S[]
  startersHint?: string
  onUseStarter?: (starter: S) => void
}

/** Formulário do modelo, com o catálogo de variáveis (clique para inserir no cursor). */
export function TemplateEditor<D extends TemplateEditorDraft, S extends { readonly name: string }>({
  kind,
  catalog,
  params,
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  activeLabel,
  textHint,
  rows = 22,
  starters = [],
  startersHint = 'Ou parta de um texto pronto:',
  onUseStarter,
}: TemplateEditorProps<D, S>) {
  const [draft, setDraft] = useState(initial)
  const [cursor, setCursor] = useState(initial.body.length)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [highlight, setHighlight] = useState(false)
  const set = (patch: Partial<TemplateEditorDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const groups = [...new Set(catalog.map((variable) => variable.group))]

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
    <Card className="ta-editor">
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
        {activeLabel}
      </label>

      <div className="ta-variables" aria-label="Variáveis disponíveis">
        <p className="ds-muted">Clique para inserir a variável onde está o cursor:</p>
        {groups.map((group) => (
          <div key={group} className="ta-variables__group">
            <strong>{group}</strong>
            <div className="ta-variables__chips">
              {catalog
                .filter((variable) => variable.group === group)
                .map((variable) => (
                  <button
                    key={variable.key}
                    type="button"
                    className="ta-chip"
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
        kind={kind}
        catalog={catalog}
        params={params}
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
      {highlight && <TagLegend text={draft.body} catalog={catalog} params={params} />}
      <TagTextArea
        label="Texto do modelo"
        value={draft.body}
        rows={rows}
        catalog={catalog}
        params={params}
        highlight={highlight}
        hint={textHint}
        onChange={(e) => {
          set({ body: e.target.value })
          setCursor(e.target.selectionStart)
        }}
        onSelect={(e) => setCursor(e.currentTarget.selectionStart)}
      />
      {onUseStarter && starters.length > 0 && draft.body.trim() === '' && (
        <div className="ta-starters" aria-label="Textos prontos">
          <p className="ds-muted">{startersHint}</p>
          <div className="ds-actions">
            {starters.map((starter) => (
              <Button key={starter.name} variant="ghost" onClick={() => onUseStarter(starter)}>
                {starter.name}
              </Button>
            ))}
          </div>
        </div>
      )}
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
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
