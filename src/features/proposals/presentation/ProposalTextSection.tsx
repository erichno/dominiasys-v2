import { useState } from 'react'
import { useProposals } from './proposals-context'
import type { ProposalDraft } from '../domain/proposal'
import type { ProposalTemplate } from '../domain/template'
import { PARAMS, paramsUsedBy } from '../domain/variables'
import { Button, Card, SelectField, TextAreaField, TextField } from '@/shared/ui'

/**
 * Texto da proposta: escrito à mão ou gerado de um modelo (preenchido com os dados do cliente e da Domínia).
 * Quem usa recebe o texto por `onBodyChange` e mostra os avisos (`onError`/`onNotice`).
 */
export function ProposalTextSection({
  draft,
  templates,
  onBodyChange,
  onError,
  onNotice,
}: {
  draft: ProposalDraft
  templates: readonly ProposalTemplate[]
  onBodyChange: (body: string) => void
  onError: (message: string | null) => void
  onNotice: (message: string | null) => void
}) {
  const { proposals } = useProposals()
  const [templateId, setTemplateId] = useState('')
  const [params, setParams] = useState<Record<string, string>>(() =>
    Object.fromEntries(PARAMS.map((param) => [param.key, param.defaultValue])),
  )
  const [applying, setApplying] = useState(false)

  const activeTemplates = templates.filter((template) => template.active)
  const chosenTemplate = activeTemplates.find((template) => template.id === templateId)
  const usedParams = chosenTemplate ? paramsUsedBy(chosenTemplate.body) : []

  async function applyTemplate() {
    onError(null)
    onNotice(null)
    if (draft.body.trim() !== '' && !window.confirm('Substituir o texto atual da proposta pelo modelo?'))
      return
    setApplying(true)
    const result = await proposals.applyTemplate({
      templateId,
      clientId: draft.clientId,
      context: {
        title: draft.title,
        validUntil: draft.validUntil,
        deliveryNotes: draft.deliveryNotes,
        paymentTerms: draft.paymentTerms,
      },
      params,
    })
    setApplying(false)
    if (result.ok) {
      onBodyChange(result.value)
      onNotice('Texto gerado do modelo. Revise e ajuste o que precisar.')
    } else onError(result.error.message)
  }

  return (
    <Card className="pr-section">
      <h2>Texto da proposta</h2>
      <p className="ds-muted">
        Condições gerais, limites do serviço, contratação… Parta de um modelo (preenchido com os dados do
        cliente e da Domínia) ou escreva à mão.
      </p>
      {activeTemplates.length > 0 && (
        <div className="ds-form-grid">
          <SelectField
            label="Modelo de texto"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            <option value="">Escolha um modelo…</option>
            {activeTemplates.map((template) => (
              <option key={template.id} value={template.id}>
                {template.name}
              </option>
            ))}
          </SelectField>
          {usedParams.map((param) => (
            <TextField
              key={param.key}
              label={param.label}
              value={params[param.key] ?? ''}
              hint={param.hint}
              inputMode={param.kind === 'money' ? 'decimal' : undefined}
              onChange={(event) => setParams((current) => ({ ...current, [param.key]: event.target.value }))}
            />
          ))}
        </div>
      )}
      {activeTemplates.length > 0 && (
        <div>
          <Button
            variant="secondary"
            onClick={() => void applyTemplate()}
            disabled={templateId === '' || draft.clientId === ''}
            loading={applying}
          >
            Gerar texto do modelo
          </Button>
          {templateId !== '' && draft.clientId === '' && (
            <span className="ds-muted"> Escolha o cliente primeiro.</span>
          )}
        </div>
      )}
      <TextAreaField
        label="Texto"
        value={draft.body}
        rows={14}
        maxLength={100000}
        hint="Linha com “# ” vira título de seção (numerada); “- ” vira item de lista; **negrito**. Trechos [preencher: …] bloqueiam o envio até serem resolvidos."
        onChange={(event) => onBodyChange(event.target.value)}
      />
    </Card>
  )
}
