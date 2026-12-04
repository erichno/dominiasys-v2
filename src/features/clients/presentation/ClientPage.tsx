import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ClientForm } from './ClientForm'
import { useClients } from './clients-context'
import { ContactsSection } from './ContactsSection'
import { toDraft, type ClientDetail, type ClientDraft } from '../domain/client'
import { useAccess } from '@/features/access-control'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, PageHeader, Spinner } from '@/shared/ui'

function ClientDetails({ detail, reload }: { detail: ClientDetail; reload: () => void }) {
  const { clients } = useClients()
  const { policy } = useAccess()
  const canEdit = policy.can('clientes', 2)
  const { client } = detail
  const [draft, setDraft] = useState<ClientDraft>(toDraft(client))
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)

  async function save() {
    setSaving(true)
    setMessage(null)
    const result = await clients.update(client.id, draft)
    setSaving(false)
    if (result.ok) {
      setMessage({ tone: 'success', text: 'Cliente salvo.' })
      reload()
    } else setMessage({ tone: 'danger', text: result.error.message })
  }

  async function toggleArchived() {
    const archiving = !client.archived
    const question = archiving
      ? `Arquivar ${client.name}? Ele some da lista, mas as propostas e os contratos continuam.`
      : `Reativar ${client.name}?`
    if (!window.confirm(question)) return
    const result = await clients.setArchived(client.id, archiving)
    if (result.ok) reload()
    else setMessage({ tone: 'danger', text: result.error.message })
  }

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/clientes">← Clientes</Link>}
        title={client.name}
        description={client.archived ? <Badge tone="danger">Arquivado</Badge> : undefined}
        actions={
          <>
            {policy.can('propostas', 1) && (
              <Link className="ds-link" to={`/painel/propostas?cliente=${client.id}`}>
                Ver propostas
              </Link>
            )}
            {policy.can('contratos', 1) && (
              <Link className="ds-link" to={`/painel/contratos?cliente=${client.id}`}>
                Ver contratos
              </Link>
            )}
            {canEdit && (
              <Button variant="secondary" onClick={() => void toggleArchived()}>
                {client.archived ? 'Reativar' : 'Arquivar'}
              </Button>
            )}
          </>
        }
      />

      <Card className="cl-section">
        <h2>Dados</h2>
        <ClientForm
          draft={draft}
          disabled={!canEdit}
          onChange={(patch) => setDraft((c) => ({ ...c, ...patch }))}
        />
        {message && <Alert tone={message.tone}>{message.text}</Alert>}
        {canEdit && (
          <div className="ds-actions ds-actions--end">
            <Button onClick={() => void save()} loading={saving}>
              Salvar alterações
            </Button>
          </div>
        )}
      </Card>

      <ContactsSection clientId={client.id} contacts={detail.contacts} canEdit={canEdit} onChanged={reload} />
    </div>
  )
}

export default function ClientPage() {
  const { id = '' } = useParams()
  const { clients } = useClients()
  const { state, reload } = useLoad(() => clients.get(id), [clients, id])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error')
    return (
      <div className="ds-page">
        <Alert tone="danger">{state.message}</Alert>
        <Link className="ds-link" to="/painel/clientes">
          ← Voltar para clientes
        </Link>
      </div>
    )
  return <ClientDetails detail={state.value} reload={reload} />
}
