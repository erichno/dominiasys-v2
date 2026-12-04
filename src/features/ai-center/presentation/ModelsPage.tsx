import { Link } from 'react-router-dom'
import { AiCenterHeader, PROVIDERS_PATH } from './AiCenterHeader'
import { ModelCatalog } from './ModelCatalog'
import { PurposesTable } from './PurposesTable'
import { useCenterScreen } from './use-center-screen'
import { modelLabel } from '../domain/ai-center'
import { Alert, Card, EmptyState, Spinner } from '@/shared/ui'

/** Área "Modelos": o modelo de cada uso da IA no sistema e o catálogo de modelos habilitados. */
export default function ModelsPage() {
  const { center: useCases, state, busy, notice, run } = useCenterScreen()

  return (
    <div className="ds-page">
      <AiCenterHeader
        description="Escolha qual modelo responde por cada uso da IA. Toda a aplicação passa a usar a escolha na hora, sem mudar código."
        notice={notice}
      />

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (!state.value.providers.some((p) => p.connected) ? (
          <EmptyState title="Nenhum provedor conectado">
            Conecte a chave de um provedor em{' '}
            <Link className="ds-link" to={PROVIDERS_PATH}>
              Provedores e chaves
            </Link>{' '}
            para escolher os modelos.
          </EmptyState>
        ) : (
          <>
            <section className="ai-section" aria-labelledby="ai-purposes-title">
              <h2 id="ai-purposes-title">Modelo de cada uso</h2>
              <p className="ds-muted">
                O <strong>padrão</strong> atende todo recurso de IA sem modelo próprio. Cada funcionalidade
                que usa IA registra o seu uso, e ele aparece aqui.
              </p>
              <PurposesTable
                center={state.value}
                busy={busy}
                onAssign={(purpose, ref) =>
                  void run(
                    `assign:${purpose.key}`,
                    () => useCases.assign(state.value, purpose.key, ref),
                    () => ({
                      tone: 'success',
                      text: ref
                        ? `${purpose.label}: ${modelLabel(state.value, ref)}.`
                        : `${purpose.label}: ${purpose.key === 'padrao' ? 'sem modelo (IA desligada)' : 'usa o padrão'}.`,
                    }),
                  )
                }
                onTest={(ref, options) => useCases.test(ref, options)}
              />
            </section>

            <section className="ai-section" aria-labelledby="ai-catalog-title">
              <h2 id="ai-catalog-title">Catálogo de modelos</h2>
              <Card className="ai-note">
                Só os modelos habilitados podem ser escolhidos. Para trazer modelos novos do provedor, use
                “Atualizar modelos” em Provedores e chaves.
              </Card>
              <ModelCatalog
                center={state.value}
                busy={busy}
                onToggle={(model, enabled) =>
                  void run(
                    `toggle:${model.provider}/${model.modelId}`,
                    () => useCases.setModelEnabled(state.value, model, enabled),
                    () => null,
                  )
                }
              />
            </section>
          </>
        ))}
    </div>
  )
}
