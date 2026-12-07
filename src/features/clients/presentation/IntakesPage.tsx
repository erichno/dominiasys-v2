import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useClients } from './clients-context'
import { INTAKE_STATUS_LABELS, INTAKE_PATH, type Intake } from '../domain/intake'
import { formatDocument, formatZip } from '@/shared/kernel/document'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner, TextField } from '@/shared/ui'

const TONE = { pendente: 'warning', convertida: 'success', descartada: 'neutral' } as const

const addressOf = (i: Intake) =>
  [
    [i.street, i.streetNumber].filter(Boolean).join(', nº '),
    i.complement,
    i.district,
    i.zip ? `CEP ${formatZip(i.zip)}` : '',
    [i.city, i.state].filter(Boolean).join('/'),
  ]
    .filter(Boolean)
    .join(' · ')

function IntakeCard({ intake: item, onChanged }: { intake: Intake; onChanged: () => void }) {
  const { intake } = useClients()
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  async function convert() {
    setBusy(true)
    setError(null)
    const result = await intake.convert(item.id)
    setBusy(false)
    if (result.ok) navigate(`/painel/clientes/${result.value}`)
    else setError(result.error.message)
  }

  async function discard() {
    setBusy(true)
    setError(null)
    const result = await intake.discard(item.id, reason)
    setBusy(false)
    if (result.ok) onChanged()
    else setError(result.error.message)
  }

  return (
    <Card className="cl-intake">
      <div className="cl-intake__head">
        <div>
          <h2>{item.name}</h2>
          <p className="ds-muted">
            {[formatDocument(item.document), item.email, item.phone].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="cl-intake__badges">
          {item.source === 'site' && <Badge tone="brand">Contato pelo site</Badge>}
          <Badge tone={TONE[item.status]}>{INTAKE_STATUS_LABELS[item.status]}</Badge>
        </div>
      </div>
      <dl className="cl-intake__data">
        {addressOf(item) && (
          <>
            <dt>Endereço</dt>
            <dd>{addressOf(item)}</dd>
          </>
        )}
        {item.repName && (
          <>
            <dt>Representante legal</dt>
            <dd>
              {item.repName}
              {item.repDocument ? `, CPF ${formatDocument(item.repDocument)}` : ''}
              {item.repRole ? ` (${item.repRole})` : ''}
            </dd>
          </>
        )}
        {item.contactName && (
          <>
            <dt>Contato</dt>
            <dd>
              {[item.contactName, item.contactRole, item.contactEmail, item.contactPhone]
                .filter(Boolean)
                .join(' · ')}
            </dd>
          </>
        )}
        {item.interest && (
          <>
            <dt>Interesse</dt>
            <dd>{item.interest}</dd>
          </>
        )}
        {item.message && (
          <>
            <dt>{item.source === 'site' ? 'Mensagem' : 'Recado'}</dt>
            <dd>{item.message}</dd>
          </>
        )}
        <dt>Recebida em</dt>
        <dd>{new Date(item.submittedAt).toLocaleString('pt-BR')}</dd>
        {item.status === 'descartada' && item.discardReason && (
          <>
            <dt>Motivo do descarte</dt>
            <dd>{item.discardReason}</dd>
          </>
        )}
      </dl>
      {error && <Alert tone="danger">{error}</Alert>}
      {item.status === 'pendente' &&
        (discarding ? (
          <div className="cl-intake__discard">
            <TextField
              label="Motivo (opcional)"
              value={reason}
              maxLength={1000}
              onChange={(event) => setReason(event.target.value)}
            />
            <div className="ds-actions ds-actions--end">
              <Button variant="ghost" onClick={() => setDiscarding(false)} disabled={busy}>
                Voltar
              </Button>
              <Button variant="danger" onClick={() => void discard()} loading={busy}>
                Confirmar descarte
              </Button>
            </div>
          </div>
        ) : (
          <div className="ds-actions ds-actions--end">
            <Button variant="ghost" onClick={() => setDiscarding(true)} disabled={busy}>
              Descartar
            </Button>
            <Button onClick={() => void convert()} loading={busy}>
              Converter em cliente
            </Button>
          </div>
        ))}
      {item.status === 'convertida' && item.clientId && (
        <Link className="ds-link" to={`/painel/clientes/${item.clientId}`}>
          Abrir o cliente
        </Link>
      )}
    </Card>
  )
}

export default function IntakesPage() {
  const services = useClients()
  const { state, reload } = useLoad(() => services.intake.list(), [services])
  const [copied, setCopied] = useState(false)
  const link = `${window.location.origin}${INTAKE_PATH}`

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }

  const items = state.status === 'ready' ? state.value : []
  const pending = items.filter((i) => i.status === 'pendente')
  const handled = items.filter((i) => i.status !== 'pendente')

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/clientes">← Clientes</Link>}
        title="Fichas e contatos recebidos"
        description="Fichas cadastrais enviadas pelos clientes e contatos feitos na página principal. Confira e converta em cliente."
        actions={
          <Button variant="ghost" onClick={() => void copy()}>
            {copied ? 'Link copiado' : 'Copiar link da ficha'}
          </Button>
        }
      />
      <p className="ds-muted">
        Link para enviar ao cliente: <code>{link}</code>
      </p>
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && (
        <>
          {pending.length === 0 ? (
            <EmptyState title="Nada pendente">
              Quando um cliente enviar a ficha ou alguém pedir contato pelo site, aparece aqui.
            </EmptyState>
          ) : (
            pending.map((item) => <IntakeCard key={item.id} intake={item} onChanged={reload} />)
          )}
          {handled.length > 0 && (
            <details className="cl-intake__handled">
              <summary>Já tratadas ({handled.length})</summary>
              {handled.map((item) => (
                <IntakeCard key={item.id} intake={item} onChanged={reload} />
              ))}
            </details>
          )}
        </>
      )}
    </div>
  )
}
