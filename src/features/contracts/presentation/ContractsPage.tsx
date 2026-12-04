import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { StatusBadge } from './StatusBadge'
import { useContracts } from './contracts-context'
import {
  CONTRACT_STATUS_LABELS,
  CONTRACT_STATUSES,
  formatContractNumber,
  type Contract,
  type ContractStatus,
} from '../domain/contract'
import { useAccess } from '@/features/access-control'
import { formatCents, formatIsoDate } from '@/shared/kernel/money'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, EmptyState, PageHeader, SelectField, Spinner, Table, TextField } from '@/shared/ui'

const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()

function ContractsTable({
  contracts,
  clients,
}: {
  contracts: readonly Contract[]
  clients: Map<string, string>
}) {
  return (
    <Table>
      <thead>
        <tr>
          <th>Nº</th>
          <th>Contrato</th>
          <th>Valor</th>
          <th>Vigência</th>
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>
        {contracts.map((contract) => (
          <tr key={contract.id}>
            <td>{formatContractNumber(contract.number)}</td>
            <td>
              <Link className="ds-link" to={`/painel/contratos/${contract.id}`}>
                {contract.title}
              </Link>
              <div className="ds-muted">{clients.get(contract.clientId) ?? 'Cliente removido'}</div>
            </td>
            <td>
              {formatCents(contract.valueCents)}
              {contract.monthlyCents > 0 && (
                <div className="ds-muted">+ {formatCents(contract.monthlyCents)}/mês</div>
              )}
            </td>
            <td>
              {contract.startsOn || contract.endsOn
                ? `${formatIsoDate(contract.startsOn) || '…'} a ${formatIsoDate(contract.endsOn) || '…'}`
                : '—'}
            </td>
            <td>
              <StatusBadge status={contract.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}

export default function ContractsPage() {
  const { contracts } = useContracts()
  const { policy } = useAccess()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const canEdit = policy.can('contratos', 2)
  const { state } = useLoad(async () => {
    const [list, clients] = await Promise.all([contracts.list(), contracts.clientOptions()])
    if (!list.ok) return list
    if (!clients.ok) return clients
    return { ok: true as const, value: { list: list.value, clients: clients.value } }
  }, [contracts])
  const [query, setQuery] = useState('')
  const [status, setStatus] = useState<ContractStatus | ''>('')
  const [clientId, setClientId] = useState(params.get('cliente') ?? '')

  const names = useMemo(
    () =>
      new Map<string, string>(state.status === 'ready' ? state.value.clients.map((c) => [c.id, c.name]) : []),
    [state],
  )
  const visible = useMemo(() => {
    if (state.status !== 'ready') return []
    const text = fold(query.trim())
    return state.value.list.filter((contract) => {
      if (status && contract.status !== status) return false
      if (clientId && contract.clientId !== clientId) return false
      if (text === '') return true
      return fold(
        `${contract.title} ${names.get(contract.clientId) ?? ''} ${formatContractNumber(contract.number)}`,
      ).includes(text)
    })
  }, [state, query, status, clientId, names])

  return (
    <div className="ds-page">
      <PageHeader
        title="Contratos"
        description="Contratos gerados a partir de propostas aprovadas e dos modelos da Domínia."
        actions={
          <>
            <Link className="ds-link" to="/painel/contratos/modelos">
              Modelos de contrato
            </Link>
            {canEdit && <Button onClick={() => navigate('/painel/contratos/novo')}>Novo contrato</Button>}
          </>
        }
      />

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.list.length === 0 ? (
          <EmptyState title="Nenhum contrato ainda">
            {canEdit
              ? 'Aprove uma proposta e gere o contrato a partir dela, ou crie um contrato avulso.'
              : 'Quando um contrato for criado, ele aparece aqui.'}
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
                onChange={(event) => setStatus(event.target.value as ContractStatus | '')}
              >
                <option value="">Todas</option>
                {CONTRACT_STATUSES.map((value) => (
                  <option key={value} value={value}>
                    {CONTRACT_STATUS_LABELS[value]}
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
              <EmptyState title="Nenhum contrato encontrado">Ajuste a busca ou os filtros.</EmptyState>
            ) : (
              <ContractsTable contracts={visible} clients={names} />
            )}
          </>
        ))}
    </div>
  )
}
