import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { StatusBadge } from './StatusBadge'
import { useProposals } from './proposals-context'
import { proposalTotals } from '../domain/pricing'
import {
  formatProposalNumber,
  PROPOSAL_STATUS_LABELS,
  PROPOSAL_STATUSES,
  type ClientOption,
  type Proposal,
  type ProposalStatus,
} from '../domain/proposal'
import { isExpired } from '../domain/status-rules'
import { useAccess } from '@/features/access-control'
import { useLoad } from '@/shared/kernel/use-load'
import { formatCents, formatIsoDate, todayIso } from '@/shared/kernel/money'
import { Alert, Button, EmptyState, PageHeader, SelectField, Spinner, Table, TextField } from '@/shared/ui'

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function ProposalsTable({
  proposals,
  clients,
}: {
  proposals: readonly Proposal[]
  clients: Map<string, string>
}) {
  const today = todayIso()
  return (
    <Table>
      <thead>
        <tr>
          <th>Nº</th>
          <th>Proposta</th>
          <th>Valor</th>
          <th>Validade</th>
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>
        {proposals.map((proposal) => {
          const totals = proposalTotals(proposal.items, proposal.discountCents)
          return (
            <tr key={proposal.id}>
              <td>{formatProposalNumber(proposal.number)}</td>
              <td>
                <Link className="ds-link" to={`/painel/propostas/${proposal.id}`}>
                  {proposal.title}
                </Link>
                <div className="ds-muted">{clients.get(proposal.clientId) ?? 'Cliente removido'}</div>
              </td>
              <td>
                {formatCents(totals.totalCents)}
                {totals.monthlyCents > 0 && (
                  <div className="ds-muted">+ {formatCents(totals.monthlyCents)}/mês</div>
                )}
              </td>
              <td>{formatIsoDate(proposal.validUntil) || '—'}</td>
              <td>
                <StatusBadge
                  status={proposal.status}
                  expired={isExpired(proposal.status, proposal.validUntil, today)}
                />
              </td>
            </tr>
          )
        })}
      </tbody>
    </Table>
  )
}

export default function ProposalsPage() {
  const { proposals } = useProposals()
  const { policy } = useAccess()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const canEdit = policy.can('propostas', 2)
  const { state } = useLoad(async () => {
    const [list, clients] = await Promise.all([proposals.list(), proposals.clientOptions()])
    if (!list.ok) return list
    if (!clients.ok) return clients
    return { ok: true as const, value: { list: list.value, clients: clients.value } }
  }, [proposals])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<ProposalStatus | ''>('')
  const [clientId, setClientId] = useState(params.get('cliente') ?? '')

  const names = useMemo(
    () =>
      new Map<string, string>(
        state.status === 'ready' ? state.value.clients.map((c: ClientOption) => [c.id, c.name]) : [],
      ),
    [state],
  )
  const visible = useMemo(() => {
    if (state.status !== 'ready') return []
    const text = fold(query.trim())
    return state.value.list.filter((proposal) => {
      if (status && proposal.status !== status) return false
      if (clientId && proposal.clientId !== clientId) return false
      if (text === '') return true
      const haystack = fold(
        `${proposal.title} ${names.get(proposal.clientId) ?? ''} ${formatProposalNumber(proposal.number)}`,
      )
      return haystack.includes(text)
    })
  }, [state, query, status, clientId, names])

  return (
    <div className="ds-page">
      <PageHeader
        title="Propostas"
        description="Propostas comerciais por linha de negócio: Consulting, Solutions, Academy e Products."
        actions={
          <>
            <Link className="ds-link" to="/painel/propostas/modelos">
              Modelos de texto
            </Link>
            {canEdit && <Button onClick={() => navigate('/painel/propostas/nova')}>Nova proposta</Button>}
          </>
        }
      />

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.list.length === 0 ? (
          <EmptyState title="Nenhuma proposta ainda">
            {canEdit
              ? 'Crie a primeira proposta a partir de um cliente cadastrado.'
              : 'Quando uma proposta for criada, ela aparece aqui.'}
          </EmptyState>
        ) : (
          <>
            <div className="ds-toolbar">
              <TextField
                label="Buscar"
                type="search"
                value={query}
                placeholder="Título, cliente ou número…"
                onChange={(event) => setQuery(event.target.value)}
              />
              <SelectField
                label="Situação"
                value={status}
                onChange={(event) => setStatus(event.target.value as ProposalStatus | '')}
              >
                <option value="">Todas</option>
                {PROPOSAL_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {PROPOSAL_STATUS_LABELS[value]}
                  </option>
                ))}
              </SelectField>
              <SelectField
                label="Cliente"
                value={clientId}
                onChange={(event) => setClientId(event.target.value)}
              >
                <option value="">Todos</option>
                {state.value.clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name}
                  </option>
                ))}
              </SelectField>
            </div>
            {visible.length === 0 ? (
              <EmptyState title="Nenhuma proposta encontrada">Ajuste a busca ou os filtros.</EmptyState>
            ) : (
              <ProposalsTable proposals={visible} clients={names} />
            )}
          </>
        ))}
    </div>
  )
}
