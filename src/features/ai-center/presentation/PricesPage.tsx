import { useState } from 'react'
import { AiCenterHeader } from './AiCenterHeader'
import { formatDay, formatDecimal, formatUsd } from './format'
import { useCenterScreen } from './use-center-screen'
import type { AiCenter } from '../domain/ai-center'
import { priceFor, samePrice, type AiPrice, type PriceDraft } from '../domain/pricing'
import { Alert, Button, Card, SelectField, Spinner, Table, TextField } from '@/shared/ui'

const today = () => new Date().toLocaleDateString('sv-SE') // AAAA-MM-DD no fuso local

const emptyDraft = (provider: string): PriceDraft => ({
  provider,
  modelPrefix: '',
  input: '',
  output: '',
  free: false,
  note: '',
  sourceUrl: '',
  checkedOn: today(),
})

const draftOf = (price: AiPrice): PriceDraft => ({
  provider: price.provider,
  modelPrefix: price.modelPrefix,
  input: formatDecimal(price.inputUsdPerMTok),
  output: formatDecimal(price.outputUsdPerMTok),
  free: price.free,
  note: price.note,
  sourceUrl: price.sourceUrl ?? '',
  checkedOn: price.checkedOn,
})

interface PriceFormProps {
  center: AiCenter
  initial: PriceDraft
  editing: boolean
  busy: boolean
  onSave: (draft: PriceDraft) => Promise<boolean>
  onCancel: () => void
}

function PriceForm({ center, initial, editing, busy, onSave, onCancel }: PriceFormProps) {
  const [draft, setDraft] = useState(initial)
  const set = (change: Partial<PriceDraft>) => setDraft((current) => ({ ...current, ...change }))

  return (
    <Card className="ai-section" aria-labelledby="ai-price-form">
      <h2 id="ai-price-form">{editing ? 'Editar preço' : 'Cadastrar preço'}</h2>
      <form
        className="ai-provider__form"
        onSubmit={(event) => {
          event.preventDefault()
          void onSave(draft).then((saved) => saved && !editing && setDraft(emptyDraft(draft.provider)))
        }}
      >
        <div className="ds-form-grid">
          <SelectField
            label="Provedor"
            value={draft.provider}
            disabled={editing}
            onChange={(event) => set({ provider: event.target.value })}
          >
            {center.providers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </SelectField>
          <TextField
            label="Início do código do modelo"
            value={draft.modelPrefix}
            disabled={editing}
            placeholder="ex.: gpt-5-mini"
            hint="Vale para todo modelo cujo código começa assim. Em branco: todos os modelos do provedor."
            onChange={(event) => set({ modelPrefix: event.target.value })}
          />
          <TextField
            label="Entrada (US$ por 1M de tokens)"
            inputMode="decimal"
            value={draft.free ? '0' : draft.input}
            disabled={draft.free}
            onChange={(event) => set({ input: event.target.value })}
          />
          <TextField
            label="Saída (US$ por 1M de tokens)"
            inputMode="decimal"
            value={draft.free ? '0' : draft.output}
            disabled={draft.free}
            onChange={(event) => set({ output: event.target.value })}
          />
          <TextField
            label="Fonte (página de preços)"
            type="url"
            value={draft.sourceUrl}
            placeholder="https://…"
            onChange={(event) => set({ sourceUrl: event.target.value })}
          />
          <TextField
            label="Conferido em"
            type="date"
            value={draft.checkedOn}
            onChange={(event) => set({ checkedOn: event.target.value })}
          />
          <TextField
            label="Observação"
            value={draft.note}
            maxLength={200}
            onChange={(event) => set({ note: event.target.value })}
          />
        </div>
        <label className="ds-check">
          <input
            type="checkbox"
            checked={draft.free}
            onChange={(event) => set({ free: event.target.checked })}
          />
          Gratuito (custo zero)
        </label>
        <div className="ds-actions">
          <Button type="submit" loading={busy}>
            {editing ? 'Salvar preço' : 'Cadastrar preço'}
          </Button>
          {editing && (
            <Button variant="ghost" onClick={onCancel} disabled={busy}>
              Cancelar
            </Button>
          )}
        </div>
      </form>
    </Card>
  )
}

/** Sugestão do formulário: o primeiro provedor conectado (é para ele que se cadastra preço). */
const defaultProvider = (center: AiCenter) =>
  (center.providers.find((p) => p.connected) ?? center.providers[0])?.id ?? ''

/** Modelos habilitados que nenhuma linha da tabela cobre: o custo deles fica sem estimativa. */
const unpricedModels = (center: AiCenter) =>
  center.models.filter((m) => m.enabled && priceFor(center.prices, m) === null)

function PricesConsole({ center, screen }: { center: AiCenter; screen: ReturnType<typeof useCenterScreen> }) {
  const [editing, setEditing] = useState<AiPrice | null>(null)
  const providerLabel = (id: string) => center.providers.find((p) => p.id === id)?.label ?? id
  const missing = unpricedModels(center)

  return (
    <>
      <Alert tone="info">
        Os provedores não informam preço pela API: esta tabela é mantida aqui e o custo mostrado em Consumo é
        uma <strong>estimativa</strong> (tokens × preço). Confira de tempos em tempos na página do provedor; a
        fatura oficial é a dele.
      </Alert>

      <PriceForm
        key={editing ? `${editing.provider}/${editing.modelPrefix}` : 'novo'}
        center={center}
        initial={editing ? draftOf(editing) : emptyDraft(defaultProvider(center))}
        editing={editing !== null}
        busy={screen.busy === 'price:save'}
        onCancel={() => setEditing(null)}
        onSave={(draft) =>
          screen.run(
            'price:save',
            () => screen.services.prices.save(draft),
            () => {
              setEditing(null)
              return { tone: 'success', text: `Preço de ${providerLabel(draft.provider)} salvo.` }
            },
          )
        }
      />

      {missing.length > 0 && (
        <Alert tone="warning">
          Sem preço na tabela (custo não estimado):{' '}
          {missing.map((m) => `${providerLabel(m.provider)} · ${m.label}`).join(', ')}.
        </Alert>
      )}

      <Table className="ai-prices">
        <thead>
          <tr>
            <th scope="col">Provedor</th>
            <th scope="col">Modelos que começam com</th>
            <th scope="col">Entrada / 1M</th>
            <th scope="col">Saída / 1M</th>
            <th scope="col">Observação</th>
            <th scope="col">Conferido</th>
            <th scope="col">
              <span className="ds-muted">Ações</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {center.prices.map((price) => (
            <tr key={`${price.provider}/${price.modelPrefix}`}>
              <td>{providerLabel(price.provider)}</td>
              <td>
                <code>{price.modelPrefix || 'todos'}</code>
              </td>
              <td>{price.free ? 'Gratuito' : formatUsd(price.inputUsdPerMTok)}</td>
              <td>{price.free ? '—' : formatUsd(price.outputUsdPerMTok)}</td>
              <td>{price.note}</td>
              <td>
                {price.sourceUrl ? (
                  <a className="ds-link" href={price.sourceUrl} target="_blank" rel="noreferrer">
                    {formatDay(price.checkedOn)}
                  </a>
                ) : (
                  formatDay(price.checkedOn)
                )}
              </td>
              <td>
                <div className="ds-actions">
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Editar preço de ${price.modelPrefix || providerLabel(price.provider)}`}
                    onClick={() => setEditing(price)}
                    disabled={screen.busy !== null}
                  >
                    Editar
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    aria-label={`Apagar preço de ${price.modelPrefix || providerLabel(price.provider)}`}
                    disabled={screen.busy !== null}
                    onClick={() => {
                      if (
                        !window.confirm(
                          'Apagar este preço? Os modelos que ele cobria ficam sem estimativa de custo.',
                        )
                      )
                        return
                      void screen.run(
                        'price:delete',
                        () => screen.services.prices.remove(price),
                        () => {
                          if (editing && samePrice(editing, price)) setEditing(null)
                          return { tone: 'success', text: 'Preço apagado.' }
                        },
                      )
                    }}
                  >
                    Apagar
                  </Button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </Table>
    </>
  )
}

/** Área "Preços": a tabela usada para estimar o custo de cada chamada. */
export default function PricesPage() {
  const screen = useCenterScreen()
  const { state, notice } = screen

  return (
    <div className="ds-page">
      <AiCenterHeader
        description="Preço de cada modelo em dólares por 1 milhão de tokens, usado para estimar o custo do consumo."
        notice={notice}
      />
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && <PricesConsole center={state.value} screen={screen} />}
    </div>
  )
}
