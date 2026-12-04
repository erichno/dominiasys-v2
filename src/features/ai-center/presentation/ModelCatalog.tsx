import { useMemo, useState } from 'react'
import { formatPrice, plural } from './format'
import { purposesUsing, type AiCenter, type AiModel, type AiProvider } from '../domain/ai-center'
import { priceFor } from '../domain/pricing'
import { Card, TextField } from '@/shared/ui'

interface ModelCatalogProps {
  center: AiCenter
  busy: string | null
  onToggle: (model: AiModel, enabled: boolean) => void
}

function ProviderModels({
  center,
  provider,
  query,
  busy,
  onToggle,
}: ModelCatalogProps & { provider: AiProvider; query: string }) {
  const all = center.models.filter((m) => m.provider === provider.id)
  const visible = all.filter((m) => `${m.label} ${m.modelId}`.toLowerCase().includes(query))
  const enabled = all.filter((m) => m.enabled).length

  return (
    <Card className="ai-catalog" aria-labelledby={`ai-catalog-${provider.id}`}>
      <div className="ai-provider__head">
        <h3 id={`ai-catalog-${provider.id}`}>{provider.label}</h3>
        <span className="ds-muted">
          {plural(enabled, 'habilitado', 'habilitados')} de {all.length}
        </span>
      </div>
      {visible.length === 0 ? (
        <p className="ds-muted">Nenhum modelo com esse filtro.</p>
      ) : (
        <ul className="ai-catalog__list">
          {visible.map((model) => {
            const users = purposesUsing(center, model)
            const price = priceFor(center.prices, model)
            const locked = model.enabled && users.length > 0
            return (
              <li key={model.modelId}>
                <label
                  className="ds-check"
                  title={locked ? 'Em uso: troque o modelo desses usos para desabilitar.' : undefined}
                >
                  <input
                    type="checkbox"
                    checked={model.enabled}
                    disabled={busy !== null || locked}
                    onChange={(event) => onToggle(model, event.target.checked)}
                  />
                  {model.label}
                </label>
                <span className="ai-price">{price ? formatPrice(price) : 'sem preço'}</span>
                {users.length > 0 && (
                  <span className="ai-in-use">em uso: {users.map((u) => u.label).join(', ')}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </Card>
  )
}

/** Catálogo: os modelos que cada chave libera; desabilitados não podem ser escolhidos para nenhum uso. */
export function ModelCatalog(props: ModelCatalogProps) {
  const [query, setQuery] = useState('')
  const connected = useMemo(() => props.center.providers.filter((p) => p.connected), [props.center])

  return (
    <>
      <div className="ds-toolbar">
        <TextField
          label="Filtrar modelos"
          type="search"
          value={query}
          placeholder="Nome ou código do modelo…"
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="ai-catalogs">
        {connected.map((provider) => (
          <ProviderModels
            key={provider.id}
            {...props}
            provider={provider}
            query={query.trim().toLowerCase()}
          />
        ))}
      </div>
    </>
  )
}
