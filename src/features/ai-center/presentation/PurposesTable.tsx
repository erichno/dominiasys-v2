import { useState } from 'react'
import { formatCount } from './format'
import {
  assignableModels,
  assignmentOf,
  DEFAULT_PURPOSE,
  effectiveModel,
  modelKey,
  modelLabel,
  parseModelKey,
  usageOf,
  type AiCenter,
  type AiModel,
  type AiPurpose,
  type ModelRef,
} from '../domain/ai-center'
import type { ModelTest, ModelTestOptions } from '../application/ports'
import type { Result } from '@/shared/kernel/result'
import { Badge, Button, SelectField, Table } from '@/shared/ui'

interface PurposesTableProps {
  center: AiCenter
  busy: string | null
  onAssign: (purpose: AiPurpose, ref: ModelRef | null) => void
  onTest: (ref: ModelRef, options?: ModelTestOptions) => Promise<Result<ModelTest>>
}

/** Opções do seletor: um grupo por provedor conectado, só com modelos habilitados. */
function ModelOptions({ center }: { center: AiCenter }) {
  const byProvider = new Map<string, AiModel[]>()
  for (const model of assignableModels(center)) {
    byProvider.set(model.provider, [...(byProvider.get(model.provider) ?? []), model])
  }
  return (
    <>
      {[...byProvider].map(([provider, models]) => (
        <optgroup key={provider} label={center.providers.find((p) => p.id === provider)?.label ?? provider}>
          {models.map((model) => (
            <option key={model.modelId} value={modelKey(model)}>
              {model.label}
            </option>
          ))}
        </optgroup>
      ))}
    </>
  )
}

type TestState =
  { status: 'idle' } | { status: 'testing'; image: boolean } | { status: 'done'; ok: boolean; text: string }

/** "Testar" confirma que o modelo responde; "Testar imagem" confirma que ele também lê imagens. */
function TestButton({ model, onTest }: { model: ModelRef; onTest: PurposesTableProps['onTest'] }) {
  const [state, setState] = useState<TestState>({ status: 'idle' })

  async function test(withImage: boolean) {
    setState({ status: 'testing', image: withImage })
    const result = await onTest(model, { withImage })
    const took = result.ok ? ` em ${formatCount(result.value.durationMs)} ms` : ''
    setState(
      result.ok
        ? {
            status: 'done',
            ok: true,
            text: withImage
              ? `Imagem: respondeu “${result.value.reply}”${took} (a imagem de teste é vermelha)`
              : `Respondeu “${result.value.reply}”${took}`,
          }
        : { status: 'done', ok: false, text: result.error.message },
    )
  }

  const testing = state.status === 'testing'
  return (
    <div className="ai-test">
      <div className="ai-test__buttons">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void test(false)}
          disabled={testing}
          loading={testing && !state.image}
        >
          Testar
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => void test(true)}
          disabled={testing}
          loading={testing && state.image}
        >
          Testar imagem
        </Button>
      </div>
      {state.status === 'done' && (
        <span className={state.ok ? 'ai-test__ok' : 'ai-test__fail'} role="status">
          {state.text}
        </span>
      )}
    </div>
  )
}

/** "Modelo de cada uso": escolher o modelo do padrão e, se quiser, um modelo próprio para cada uso. */
export function PurposesTable({ center, busy, onAssign, onTest }: PurposesTableProps) {
  const fallback = effectiveModel(center, DEFAULT_PURPOSE)

  return (
    <Table className="ai-purposes">
      <thead>
        <tr>
          <th>Uso</th>
          <th>Modelo escolhido</th>
          <th>Responde agora</th>
          <th>Últimos 30 dias</th>
        </tr>
      </thead>
      <tbody>
        {center.purposes.map((purpose) => {
          const isDefault = purpose.key === DEFAULT_PURPOSE
          const chosen = assignmentOf(center, purpose.key)
          const answer = effectiveModel(center, purpose.key)
          const usage = usageOf(center, purpose.key)
          return (
            <tr key={purpose.key}>
              <td>
                <strong>{purpose.label}</strong>
                {purpose.hint && <div className="ds-muted">{purpose.hint}</div>}
                <code className="ai-key">{purpose.key}</code>
              </td>
              <td>
                <SelectField
                  label={`Modelo para ${purpose.label}`}
                  className="ai-purposes__select"
                  value={chosen ? modelKey(chosen) : ''}
                  disabled={busy !== null}
                  onChange={(event) => onAssign(purpose, parseModelKey(event.target.value))}
                >
                  <option value="">
                    {isDefault
                      ? 'Nenhum (IA desligada)'
                      : `Usar o padrão${fallback ? ` (${modelLabel(center, fallback.model)})` : ''}`}
                  </option>
                  {chosen && !assignableModels(center).some((m) => modelKey(m) === modelKey(chosen)) && (
                    <option value={modelKey(chosen)} disabled>
                      {modelLabel(center, chosen)} (indisponível)
                    </option>
                  )}
                  <ModelOptions center={center} />
                </SelectField>
              </td>
              <td>
                {answer ? (
                  <div className="ai-answer">
                    <span>{modelLabel(center, answer.model)}</span>
                    {!isDefault && (
                      <Badge tone={answer.source === 'proprio' ? 'brand' : 'neutral'}>
                        {answer.source === 'proprio' ? 'Próprio' : 'Padrão'}
                      </Badge>
                    )}
                    <TestButton model={answer.model} onTest={onTest} />
                  </div>
                ) : (
                  <Badge tone="danger">Sem IA</Badge>
                )}
              </td>
              <td>
                {usage ? (
                  <>
                    {formatCount(usage.calls)} chamadas
                    {usage.errors > 0 && (
                      <div className="ai-test__fail">{formatCount(usage.errors)} com erro</div>
                    )}
                    <div className="ds-muted">
                      {formatCount(usage.inputTokens + usage.outputTokens)} tokens
                    </div>
                  </>
                ) : (
                  <span className="ds-muted">Nenhuma chamada</span>
                )}
              </td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}
