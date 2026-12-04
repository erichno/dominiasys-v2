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
import type { ModelTest } from '../application/ports'
import type { Result } from '@/shared/kernel/result'
import { Badge, Button, SelectField, Table } from '@/shared/ui'

interface PurposesTableProps {
  center: AiCenter
  busy: string | null
  onAssign: (purpose: AiPurpose, ref: ModelRef | null) => void
  onTest: (ref: ModelRef) => Promise<Result<ModelTest>>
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

function TestButton({ model, onTest }: { model: ModelRef; onTest: PurposesTableProps['onTest'] }) {
  const [state, setState] = useState<
    { status: 'idle' | 'testing' } | { status: 'done'; ok: boolean; text: string }
  >({
    status: 'idle',
  })

  async function test() {
    setState({ status: 'testing' })
    const result = await onTest(model)
    setState(
      result.ok
        ? {
            status: 'done',
            ok: true,
            text: `Respondeu “${result.value.reply}” em ${formatCount(result.value.durationMs)} ms`,
          }
        : { status: 'done', ok: false, text: result.error.message },
    )
  }

  return (
    <div className="ai-test">
      <Button variant="ghost" size="sm" onClick={() => void test()} loading={state.status === 'testing'}>
        Testar
      </Button>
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
