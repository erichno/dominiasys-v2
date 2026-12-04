import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AiCenterHeader, MODELS_PATH } from './AiCenterHeader'
import { DictationButton } from './DictationButton'
import { plural } from './format'
import { ProviderCard } from './ProviderCard'
import { useCenterScreen, type Notice } from './use-center-screen'
import type { CatalogSync } from '../application/ports'
import {
  canTranscribe,
  DEFAULT_PURPOSE,
  effectiveModel,
  modelLabel,
  type AiCenter,
} from '../domain/ai-center'
import { Alert, Card, Spinner } from '@/shared/ui'

/** Aviso depois de buscar o catálogo: quantos modelos e quais usos voltaram ao padrão. */
function syncNotice(center: AiCenter, label: string, sync: CatalogSync): Notice {
  const found = `${label}: ${plural(sync.models, 'modelo encontrado', 'modelos encontrados')}.`
  if (sync.droppedPurposes.length === 0) return { tone: 'success', text: found }
  const names = sync.droppedPurposes.map((key) => center.purposes.find((p) => p.key === key)?.label ?? key)
  return {
    tone: 'warning',
    text: `${found} O modelo escolhido para ${names.join(', ')} não existe mais no provedor: escolha outro em Modelos.`,
  }
}

function DefaultModelSummary({ center }: { center: AiCenter }) {
  const answer = effectiveModel(center, DEFAULT_PURPOSE)
  return (
    <Card className="ai-summary">
      <p className="ai-summary__eyebrow">Modelo padrão do sistema</p>
      {answer ? (
        <p className="ai-summary__model">{modelLabel(center, answer.model)}</p>
      ) : (
        <p>
          Nenhum ainda.{' '}
          {center.providers.some((p) => p.connected) ? 'Escolha' : 'Conecte um provedor abaixo e escolha'} o
          modelo em{' '}
          <Link className="ds-link" to={MODELS_PATH}>
            Modelos
          </Link>
          . Enquanto isso, os recursos de IA ficam desligados.
        </p>
      )}
    </Card>
  )
}

/** Teste de ponta a ponta da transcrição: grava, manda para o provedor e mostra o texto. */
function TranscriptionTest() {
  const [text, setText] = useState<string | null>(null)
  return (
    <Card className="ai-section" aria-labelledby="ai-transcription-test">
      <h2 id="ai-transcription-test">Transcrição de áudio</h2>
      <p className="ds-muted">
        Disponível para toda a aplicação pelo provedor conectado que transcreve (OpenAI, Groq ou Gemini).
        Grave alguns segundos para testar.
      </p>
      <div className="ai-test">
        <DictationButton label="Gravar teste" onText={setText} />
      </div>
      {text !== null && <blockquote className="ai-transcript">{text || '(sem fala reconhecida)'}</blockquote>}
    </Card>
  )
}

/** Área "Provedores e chaves": conectar a chave de cada provedor e manter o catálogo de modelos. */
export default function ProvidersPage() {
  const { center: useCases, state, busy, notice, run } = useCenterScreen()

  return (
    <div className="ds-page">
      <AiCenterHeader
        description="Cadastre a chave de API de cada provedor. Os modelos que ela libera ficam disponíveis para toda a aplicação."
        notice={notice}
      />

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && (
        <>
          <DefaultModelSummary center={state.value} />
          <p className="ds-muted">
            Dá para manter vários provedores conectados ao mesmo tempo. Cada chamada é cobrada pelo provedor,
            na conta dona da chave.
          </p>
          <div className="ai-providers">
            {state.value.providers.map((provider) => {
              const models = state.value.models.filter((m) => m.provider === provider.id)
              const action = busy?.startsWith(`${provider.id}:`) ? busy.slice(provider.id.length + 1) : null
              return (
                <ProviderCard
                  key={provider.id}
                  provider={provider}
                  models={{ total: models.length, enabled: models.filter((m) => m.enabled).length }}
                  busy={action}
                  locked={busy !== null}
                  onConnect={(apiKey) =>
                    run(
                      `${provider.id}:connect`,
                      () => useCases.connect(provider.id, apiKey),
                      (sync) => syncNotice(state.value, provider.label, sync),
                    )
                  }
                  onRefresh={() =>
                    void run(
                      `${provider.id}:refresh`,
                      () => useCases.refreshModels(provider.id),
                      (sync) => syncNotice(state.value, provider.label, sync),
                    )
                  }
                  onDisconnect={() => {
                    if (
                      !window.confirm(
                        `Desconectar ${provider.label}? A chave é apagada e os usos que estavam com modelos dele voltam ao padrão.`,
                      )
                    )
                      return
                    void run(
                      `${provider.id}:disconnect`,
                      () => useCases.disconnect(provider.id),
                      () => ({
                        tone: 'success',
                        text: `${provider.label} desconectado. A chave foi apagada.`,
                      }),
                    )
                  }}
                />
              )
            })}
          </div>
          {canTranscribe(state.value) && <TranscriptionTest />}
        </>
      )}
    </div>
  )
}
