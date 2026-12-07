import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ClientForm } from './ClientForm'
import { useClients } from './clients-context'
import {
  CLIENT_KIND_LABELS,
  CLIENT_STAGE_LABELS,
  CLIENT_STAGES,
  EMPTY_CLIENT_DRAFT,
  type Client,
  type ClientDraft,
  type ClientStage,
} from '../domain/client'
import type { Intake } from '../domain/intake'
import { filterClients, NO_CLIENT_FILTER, type ClientFilter } from '../domain/client-filters'
import { formatDocument } from '@/shared/kernel/document'
import { useAccess } from '@/features/access-control'
import { ok } from '@/shared/kernel/result'
import { useLoad } from '@/shared/kernel/use-load'
import {
  Alert,
  Badge,
  Button,
  Card,
  EmptyState,
  PageHeader,
  SelectField,
  Spinner,
  Table,
  TextField,
} from '@/shared/ui'

const STAGE_TONE: Record<ClientStage, 'brand' | 'success' | 'neutral'> = {
  lead: 'brand',
  ativo: 'success',
  inativo: 'neutral',
}

function NewClient({ onCancel }: { onCancel: () => void }) {
  const { clients } = useClients()
  const navigate = useNavigate()
  const [draft, setDraft] = useState<ClientDraft>(EMPTY_CLIENT_DRAFT)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function create() {
    setSaving(true)
    setError(null)
    const result = await clients.create(draft)
    setSaving(false)
    if (result.ok) navigate(`/painel/clientes/${result.value}`)
    else setError(result.error.message)
  }

  return (
    <Card className="cl-new">
      <h2>Novo cliente</h2>
      <ClientForm draft={draft} onChange={(patch) => setDraft((current) => ({ ...current, ...patch }))} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
        <Button variant="ghost" onClick={onCancel} disabled={saving}>
          Cancelar
        </Button>
        <Button onClick={() => void create()} loading={saving}>
          Cadastrar cliente
        </Button>
      </div>
    </Card>
  )
}

function ClientsTable({ clients }: { clients: readonly Client[] }) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Cliente</th>
          <th>Documento</th>
          <th>E-mail</th>
          <th>Local</th>
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>
        {clients.map((client) => (
          <tr key={client.id}>
            <td>
              <Link className="ds-link" to={`/painel/clientes/${client.id}`}>
                {client.name}
              </Link>
              <div className="ds-muted">
                {CLIENT_KIND_LABELS[client.kind]}
                {client.segment && ` · ${client.segment}`}
              </div>
            </td>
            <td>{formatDocument(client.document) || '—'}</td>
            <td>{client.email || '—'}</td>
            <td>{[client.city, client.state].filter(Boolean).join('/') || '—'}</td>
            <td>
              <Badge tone={client.archived ? 'danger' : STAGE_TONE[client.stage]}>
                {client.archived ? 'Arquivado' : CLIENT_STAGE_LABELS[client.stage]}
              </Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

export default function ClientsPage() {
  const { clients, intake } = useClients()
  const { policy } = useAccess()
  const canEdit = policy.can('clientes', 2)
  const { state } = useLoad(() => clients.list(), [clients])
  // A fila de fichas só é lida por quem edita clientes; para os demais, a contagem nem é pedida.
  const intakes = useLoad(
    () => (canEdit ? intake.list() : Promise.resolve(ok<Intake[]>([]))),
    [intake, canEdit],
  )
  const pendingIntakes =
    intakes.state.status === 'ready' ? intakes.state.value.filter((i) => i.status === 'pendente').length : 0
  const [creating, setCreating] = useState(false)
  const [filter, setFilter] = useState<ClientFilter>(NO_CLIENT_FILTER)

  const visible = useMemo(
    () => (state.status === 'ready' ? filterClients(state.value, filter) : []),
    [state, filter],
  )

  return (
    <div className="ds-page">
      <PageHeader
        title="Clientes"
        description="Empresas e pessoas atendidas pela Domínia, com seus contatos."
        actions={
          canEdit &&
          !creating && (
            <>
              <Link className="ds-link" to="/painel/clientes/fichas">
                Fichas e contatos{pendingIntakes > 0 ? ` (${pendingIntakes})` : ''}
              </Link>
              <Button onClick={() => setCreating(true)}>Novo cliente</Button>
            </>
          )
        }
      />

      {creating && <NewClient onCancel={() => setCreating(false)} />}

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.length === 0 ? (
          !creating && (
            <EmptyState title="Nenhum cliente ainda">
              {canEdit
                ? 'Cadastre o primeiro cliente para começar a montar propostas e contratos.'
                : 'Quando um cliente for cadastrado, ele aparece aqui.'}
            </EmptyState>
          )
        ) : (
          <>
            <div className="ds-toolbar">
              <TextField
                label="Buscar"
                type="search"
                value={filter.query}
                placeholder="Nome, documento, e-mail, cidade…"
                onChange={(event) => setFilter((f) => ({ ...f, query: event.target.value }))}
              />
              <SelectField
                label="Situação"
                value={filter.stage}
                onChange={(event) =>
                  setFilter((f) => ({ ...f, stage: event.target.value as ClientStage | '' }))
                }
              >
                <option value="">Todas</option>
                {CLIENT_STAGES.map((stage) => (
                  <option key={stage} value={stage}>
                    {CLIENT_STAGE_LABELS[stage]}
                  </option>
                ))}
              </SelectField>
              <label className="ds-check">
                <input
                  type="checkbox"
                  checked={filter.showArchived}
                  onChange={(event) => setFilter((f) => ({ ...f, showArchived: event.target.checked }))}
                />
                Mostrar arquivados
              </label>
            </div>
            {visible.length === 0 ? (
              <EmptyState title="Nenhum cliente encontrado">Ajuste a busca ou os filtros.</EmptyState>
            ) : (
              <ClientsTable clients={visible} />
            )}
          </>
        ))}
    </div>
  )
}
