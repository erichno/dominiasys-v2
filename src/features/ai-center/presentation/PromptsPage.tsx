import { useState } from 'react'
import { useAiCenter } from './ai-center-context'
import { AiCenterHeader } from './AiCenterHeader'
import { formatDateTime, formatCount } from './format'
import { useCenterScreen } from './use-center-screen'
import { DEFAULT_PURPOSE, type AiCenter, type AiPurpose } from '../domain/ai-center'
import { MAX_PROMPT_CHARS, promptView, type PromptView } from '../domain/prompts'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, SelectField, Spinner, TextAreaField } from '@/shared/ui'

const SOURCE_LABEL: Record<PromptView['source'], string> = {
  editado: 'Editado na Central',
  padrao_do_uso: 'Prompt padrão do uso',
  herdado: 'Sem prompt próprio',
}

interface EditorProps {
  purpose: AiPurpose
  view: PromptView
  busy: string | null
  onSave: (text: string) => Promise<boolean>
  onReset: () => void
}

/** Editor de um uso. Montado de novo (key) quando o uso ou o texto salvo mudam: o rascunho recomeça. */
function PromptEditor({ purpose, view, busy, onSave, onReset }: EditorProps) {
  const { prompts } = useAiCenter()
  const [draft, setDraft] = useState(view.text ?? '')
  const history = useLoad(() => prompts.history(purpose.key), [prompts, purpose.key, view.updatedAt])
  const changed = draft.trim() !== (view.text ?? '').trim()

  return (
    <div className="ai-prompt">
      <Card className="ai-section">
        <div className="ai-provider__head">
          <h2>{purpose.label}</h2>
          <Badge tone={view.source === 'editado' ? 'brand' : 'neutral'}>{SOURCE_LABEL[view.source]}</Badge>
        </div>
        {view.source === 'herdado' && (
          <p className="ds-muted">
            {purpose.key === DEFAULT_PURPOSE
              ? 'Sem prompt, os recursos de IA usam só o que cada um enviar.'
              : 'Hoje vale o prompt que o recurso envia no código ou, se não enviar, o do Padrão do sistema. Escreva um texto para este uso ter o seu.'}
          </p>
        )}
        <form
          className="ai-provider__form"
          onSubmit={(event) => {
            event.preventDefault()
            void onSave(draft)
          }}
        >
          <TextAreaField
            label="Prompt de sistema"
            rows={12}
            value={draft}
            maxLength={MAX_PROMPT_CHARS}
            onChange={(event) => setDraft(event.target.value)}
            hint={`${formatCount(draft.length)} de ${formatCount(MAX_PROMPT_CHARS)} caracteres. Vale na próxima chamada, sem publicar nada.`}
          />
          <div className="ds-actions">
            <Button type="submit" loading={busy === 'save'} disabled={busy !== null || !changed}>
              Salvar prompt
            </Button>
            <Button
              variant="ghost"
              onClick={() => setDraft(view.text ?? '')}
              disabled={busy !== null || !changed}
            >
              Descartar alterações
            </Button>
            {view.source === 'editado' && (
              <Button
                variant="secondary"
                onClick={onReset}
                loading={busy === 'reset'}
                disabled={busy !== null}
              >
                Voltar ao padrão
              </Button>
            )}
          </div>
        </form>
        {view.source === 'editado' && (
          <p className="ds-muted">
            Editado em {formatDateTime(view.updatedAt)}.{' '}
            {view.defaultText ? 'O padrão do uso continua guardado.' : 'Este uso não tem prompt padrão.'}
          </p>
        )}
      </Card>

      <Card className="ai-section" aria-labelledby="ai-prompt-history">
        <h3 id="ai-prompt-history">Histórico</h3>
        {history.state.status === 'loading' && <Spinner />}
        {history.state.status === 'error' && <Alert tone="danger">{history.state.message}</Alert>}
        {history.state.status === 'ready' &&
          (history.state.value.length === 0 ? (
            <p className="ds-muted">Nenhuma mudança ainda.</p>
          ) : (
            <ol className="ai-history">
              {history.state.value.map((entry) => (
                <li key={entry.id}>
                  <div className="ai-history__head">
                    <span>{formatDateTime(entry.occurredAt)}</span>
                    {entry.kind === 'padrao' ? (
                      <Badge>Voltou ao padrão</Badge>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDraft(entry.text ?? '')}
                        disabled={busy !== null}
                      >
                        Usar este texto
                      </Button>
                    )}
                  </div>
                  {entry.text && <p className="ai-history__text">{entry.text}</p>}
                </li>
              ))}
            </ol>
          ))}
      </Card>
    </div>
  )
}

function PromptsConsole({
  center,
  screen,
}: {
  center: AiCenter
  screen: ReturnType<typeof useCenterScreen>
}) {
  const [selected, setSelected] = useState(DEFAULT_PURPOSE)
  const purpose = center.purposes.find((p) => p.key === selected) ?? center.purposes[0]
  if (!purpose) return null
  const view = promptView(purpose, center.prompts)
  const action = screen.busy?.startsWith('prompt:') ? screen.busy.slice('prompt:'.length) : null

  return (
    <>
      <div className="ds-toolbar">
        <SelectField
          label="Uso da IA"
          value={purpose.key}
          onChange={(event) => setSelected(event.target.value)}
        >
          {center.purposes.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
              {center.prompts.some((o) => o.purpose === p.key) ? ' (editado)' : ''}
            </option>
          ))}
        </SelectField>
      </div>
      {purpose.hint && <p className="ds-muted">{purpose.hint}</p>}
      <PromptEditor
        key={`${purpose.key}:${view.updatedAt ?? view.source}`}
        purpose={purpose}
        view={view}
        busy={action}
        onSave={(text) =>
          screen.run(
            'prompt:save',
            () => screen.services.prompts.save(purpose.key, text),
            () => ({
              tone: 'success',
              text: `${purpose.label}: prompt salvo. Vale a partir da próxima chamada.`,
            }),
          )
        }
        onReset={() => {
          if (!window.confirm(`Descartar o texto editado de “${purpose.label}” e voltar ao prompt padrão?`))
            return
          void screen.run(
            'prompt:reset',
            () => screen.services.prompts.reset(purpose.key),
            () => ({ tone: 'success', text: `${purpose.label}: voltou ao prompt padrão.` }),
          )
        }}
      />
    </>
  )
}

/** Área "Prompts": o prompt de sistema de cada uso, editável, com histórico. */
export default function PromptsPage() {
  const screen = useCenterScreen()
  const { state, notice } = screen

  return (
    <div className="ds-page">
      <AiCenterHeader
        description="Ajuste as instruções que a IA recebe em cada uso. A mudança vale na hora, para toda a aplicação."
        notice={notice}
      />
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && <PromptsConsole center={state.value} screen={screen} />}
    </div>
  )
}
