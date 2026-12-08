import { useRef, useState } from 'react'
import { useTemplateAssistant } from './template-assistant-context'
import { PURPOSE_OF, type DocumentKind, type TemplateSuggestion } from '../domain/template-assistant'
import { useAiAvailable } from '@/features/ai-center'
import type { ParamDef, VariableDef } from '@/shared/kernel/template'
import { Alert, Button, Card, TagTextArea, TextAreaField } from '@/shared/ui'

const WHAT: Record<DocumentKind, { textLabel: string; example: string; purposeLabel: string }> = {
  contrato: {
    textLabel: 'Texto do contrato',
    example: 'um contrato que você já enviou a um cliente',
    purposeLabel: 'Contratos: criar modelo a partir de um PDF',
  },
  proposta: {
    textLabel: 'Texto da proposta',
    example: 'uma proposta que você já enviou a um cliente',
    purposeLabel: 'Propostas: criar modelo a partir de um PDF',
  },
}

/**
 * "Criar o modelo a partir de um PDF": a pessoa envia o documento que já usa, a IA troca o que muda de cliente
 * para cliente pelas variáveis do catálogo e devolve o texto para revisar. Nada é aplicado sozinho —
 * `onApply` só roda quando a pessoa confirma a sugestão.
 */
export function ImportFromDocument({
  kind,
  catalog,
  params,
  hasContent,
  onApply,
}: {
  kind: DocumentKind
  catalog: readonly VariableDef[]
  params: readonly ParamDef[]
  /** O modelo já tem texto: aplicar a sugestão o substitui. */
  hasContent: boolean
  onApply: (suggestion: TemplateSuggestion) => void
}) {
  const { assistant } = useTemplateAssistant()
  const available = useAiAvailable(PURPOSE_OF[kind])
  const fileInput = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [fileName, setFileName] = useState('')
  const [source, setSource] = useState('')
  const [reading, setReading] = useState(false)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [suggestion, setSuggestion] = useState<TemplateSuggestion | null>(null)
  const { textLabel, example, purposeLabel } = WHAT[kind]

  if (available === 'checking') return null
  if (available === 'unavailable') {
    return (
      <p className="ds-muted">
        Para criar o modelo a partir de um PDF, peça ao administrador que escolha um modelo de IA para o uso “
        {purposeLabel}” na Central de IA.
      </p>
    )
  }
  if (!open) {
    return (
      <div className="ds-actions">
        <Button variant="secondary" onClick={() => setOpen(true)}>
          Criar a partir de um PDF com IA
        </Button>
      </div>
    )
  }

  function close() {
    setOpen(false)
    setFileName('')
    setSource('')
    setError(null)
    setSuggestion(null)
  }

  async function choose(file: File | undefined) {
    if (!file) return
    setError(null)
    setSuggestion(null)
    setReading(true)
    const result = await assistant.readFile(file)
    setReading(false)
    if (fileInput.current) fileInput.current.value = ''
    if (!result.ok) {
      setFileName('')
      return setError(result.error.message)
    }
    setFileName(file.name)
    setSource(result.value)
  }

  async function generate() {
    setError(null)
    setWorking(true)
    const result = await assistant.suggest(kind, source, catalog)
    setWorking(false)
    if (!result.ok) return setError(result.error.message)
    setSuggestion(result.value)
  }

  function apply() {
    if (!suggestion) return
    onApply(suggestion)
    close()
  }

  return (
    <Card className="ta-import">
      <h3>Criar o modelo a partir de um PDF</h3>
      <p className="ds-muted">
        Envie {example}. A IA troca o que muda de cliente para cliente pelas variáveis do sistema e devolve o
        texto para você revisar — nada é aplicado sem a sua confirmação.
      </p>

      <label className="ta-import__file">
        <span className="ds-field__label">Arquivo (PDF ou .txt)</span>
        <input
          ref={fileInput}
          type="file"
          accept="application/pdf,.pdf,text/plain,.txt,.md"
          disabled={reading || working}
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </label>
      {reading && <p className="ds-muted">Lendo o arquivo…</p>}
      {fileName && !reading && <p className="ds-muted">Texto extraído de {fileName}. Confira abaixo.</p>}

      <TextAreaField
        label={textLabel}
        value={source}
        rows={7}
        hint="Vem do PDF, mas você pode editar — ou colar o texto direto aqui, se o PDF for uma imagem."
        onChange={(e) => {
          setSource(e.target.value)
          setSuggestion(null)
        }}
      />

      {error && <Alert tone="danger">{error}</Alert>}
      {working && (
        <p className="ds-muted" role="status">
          A IA está montando o modelo. Documentos longos levam até 2 minutos…
        </p>
      )}

      {suggestion && (
        <section className="ta-result" aria-label="Modelo sugerido">
          <h4>Modelo sugerido: {suggestion.name || 'sem nome'}</h4>
          {suggestion.description && <p className="ds-muted">{suggestion.description}</p>}
          {suggestion.replacements.length > 0 && (
            <details>
              <summary>
                {suggestion.replacements.length} trecho{suggestion.replacements.length === 1 ? '' : 's'}{' '}
                trocado{suggestion.replacements.length === 1 ? '' : 's'} por variável
              </summary>
              <ul className="ta-result__list">
                {suggestion.replacements.map((item, index) => (
                  <li key={index}>
                    <span>{item.original}</span> → <code>{`{{${item.key}}}`}</code>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {suggestion.review.length > 0 && (
            <Alert tone="warning">
              <strong>Revise antes de usar:</strong>
              <ul className="ta-result__list">
                {suggestion.review.map((item, index) => (
                  <li key={index}>{item}</li>
                ))}
              </ul>
            </Alert>
          )}
          <TagTextArea
            label="Texto do modelo (com as variáveis em destaque)"
            value={suggestion.body}
            catalog={catalog}
            params={params}
            highlight
            readOnly
            rows={12}
          />
          {hasContent && <p className="ds-muted">Usar este modelo substitui o texto que está no editor.</p>}
          <div className="ds-actions">
            <Button onClick={apply}>Usar este modelo no editor</Button>
            <Button variant="ghost" onClick={() => void generate()} loading={working}>
              Gerar de novo
            </Button>
          </div>
        </section>
      )}

      <div className="ds-actions ds-actions--end">
        <Button variant="ghost" onClick={close} disabled={working}>
          Fechar
        </Button>
        {!suggestion && (
          <Button
            onClick={() => void generate()}
            loading={working}
            disabled={source.trim() === '' || reading}
          >
            Criar modelo com IA
          </Button>
        )}
      </div>
    </Card>
  )
}
