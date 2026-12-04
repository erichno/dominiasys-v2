import { useState } from 'react'
import { formatDateTime, plural } from './format'
import { PROVIDER_KEY_PAGES } from './provider-help'
import { transcribes, type AiProvider } from '../domain/ai-center'
import { Badge, Button, Card, TextField } from '@/shared/ui'

interface ProviderCardProps {
  provider: AiProvider
  models: { total: number; enabled: number }
  /** Ação em andamento NESTE provedor ('connect' | 'refresh' | 'disconnect'), se houver. */
  busy: string | null
  locked: boolean
  onConnect: (apiKey: string) => Promise<boolean>
  onRefresh: () => void
  onDisconnect: () => void
}

/** Um provedor: situação da chave, catálogo e as ações de conectar, atualizar e desconectar. */
export function ProviderCard({
  provider,
  models,
  busy,
  locked,
  onConnect,
  onRefresh,
  onDisconnect,
}: ProviderCardProps) {
  const [apiKey, setApiKey] = useState('')
  const [editing, setEditing] = useState(!provider.connected)
  const keyPage = PROVIDER_KEY_PAGES[provider.id]

  async function connect() {
    if (await onConnect(apiKey)) {
      setApiKey('')
      setEditing(false)
    }
  }

  return (
    <Card className="ai-provider" aria-labelledby={`ai-provider-${provider.id}`}>
      <div className="ai-provider__head">
        <h2 id={`ai-provider-${provider.id}`}>{provider.label}</h2>
        <span className="ai-badges">
          {transcribes(provider.id) && <Badge tone="brand">Transcreve áudio</Badge>}
          {provider.connected ? <Badge tone="success">Conectado</Badge> : <Badge>Sem chave</Badge>}
        </span>
      </div>

      {provider.connected && (
        <dl className="ai-facts">
          <div>
            <dt>Chave</dt>
            <dd>•••• {provider.secretHint}</dd>
          </div>
          <div>
            <dt>Modelos</dt>
            <dd>
              {plural(models.enabled, 'habilitado', 'habilitados')} de {models.total}
            </dd>
          </div>
          <div>
            <dt>Catálogo atualizado</dt>
            <dd>{formatDateTime(provider.modelsFetchedAt)}</dd>
          </div>
        </dl>
      )}

      {editing ? (
        <form
          className="ai-provider__form"
          onSubmit={(event) => {
            event.preventDefault()
            void connect()
          }}
        >
          <TextField
            label={provider.connected ? 'Nova chave de API' : 'Chave de API'}
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            hint={
              keyPage ? (
                <>
                  Gere a chave em{' '}
                  <a className="ds-link" href={keyPage} target="_blank" rel="noreferrer">
                    {new URL(keyPage).host}
                  </a>
                  . Ela é validada no provedor e guardada cifrada no servidor.
                </>
              ) : (
                'A chave é validada no provedor e guardada cifrada no servidor.'
              )
            }
          />
          <div className="ds-actions">
            <Button type="submit" loading={busy === 'connect'} disabled={locked || !apiKey.trim()}>
              {provider.connected ? 'Trocar chave' : 'Conectar'}
            </Button>
            {provider.connected && (
              <Button variant="ghost" onClick={() => setEditing(false)} disabled={locked}>
                Cancelar
              </Button>
            )}
          </div>
        </form>
      ) : (
        <div className="ds-actions">
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefresh}
            loading={busy === 'refresh'}
            disabled={locked}
          >
            Atualizar modelos
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setEditing(true)} disabled={locked}>
            Trocar chave
          </Button>
          <Button
            variant="danger"
            size="sm"
            onClick={onDisconnect}
            loading={busy === 'disconnect'}
            disabled={locked}
          >
            Desconectar
          </Button>
        </div>
      )}
    </Card>
  )
}
