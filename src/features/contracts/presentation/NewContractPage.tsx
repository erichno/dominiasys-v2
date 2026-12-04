import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useContracts } from './contracts-context'
import type { ContractOrigin } from '../application/contract-use-cases'
import type { ContractsServices } from '../application/services'
import type { ClientOption, ContractTemplate } from '../domain/contract'
import type { ProposalOption } from '../domain/source'
import { formatProposalOption } from './format'
import type { Result } from '@/shared/kernel/result'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, Card, PageHeader, SelectField, Spinner, TextField } from '@/shared/ui'

type OriginKind = 'proposal' | 'client'

interface FormData {
  proposals: ProposalOption[]
  clients: ClientOption[]
  templates: ContractTemplate[]
}

function NewContractForm({ data, preset }: { data: FormData; preset: string }) {
  const { contracts } = useContracts()
  const navigate = useNavigate()
  const hasProposals = data.proposals.length > 0
  const [kind, setKind] = useState<OriginKind>(hasProposals ? 'proposal' : 'client')
  const [proposalId, setProposalId] = useState(data.proposals.some((p) => p.id === preset) ? preset : '')
  const [clientId, setClientId] = useState('')
  const [templateId, setTemplateId] = useState(data.templates[0]?.id ?? '')
  const [title, setTitle] = useState('')
  const [startsOn, setStartsOn] = useState('')
  const [endsOn, setEndsOn] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function create() {
    setError(null)
    const origin: ContractOrigin | null =
      kind === 'proposal'
        ? proposalId
          ? { kind: 'proposal', proposalId }
          : null
        : clientId
          ? { kind: 'client', clientId }
          : null
    if (!origin) return setError(kind === 'proposal' ? 'Escolha a proposta aprovada.' : 'Escolha o cliente.')
    if (!templateId) return setError('Escolha o modelo do contrato.')
    setSaving(true)
    const result = await contracts.create({ origin, templateId, title, startsOn, endsOn })
    setSaving(false)
    if (result.ok) navigate(`/painel/contratos/${result.value}`)
    else setError(result.error.message)
  }

  if (data.templates.length === 0)
    return (
      <Alert tone="warning">
        Nenhum modelo de contrato ativo.{' '}
        <Link className="ds-link" to="/painel/contratos/modelos">
          Crie um modelo
        </Link>{' '}
        primeiro.
      </Alert>
    )

  return (
    <Card className="ct-section">
      <fieldset className="ct-origin">
        <legend>Origem do contrato</legend>
        <label className="ds-check">
          <input
            type="radio"
            name="origin"
            checked={kind === 'proposal'}
            onChange={() => setKind('proposal')}
          />
          A partir de uma proposta aprovada
        </label>
        <label className="ds-check">
          <input type="radio" name="origin" checked={kind === 'client'} onChange={() => setKind('client')} />
          Contrato avulso (só o cliente)
        </label>
      </fieldset>

      {kind === 'proposal' ? (
        <SelectField
          label="Proposta aprovada"
          value={proposalId}
          hint={hasProposals ? undefined : 'Nenhuma proposta aprovada sem contrato.'}
          onChange={(event) => setProposalId(event.target.value)}
        >
          <option value="">Escolha a proposta…</option>
          {data.proposals.map((proposal) => (
            <option key={proposal.id} value={proposal.id}>
              {formatProposalOption(proposal)}
            </option>
          ))}
        </SelectField>
      ) : (
        <SelectField label="Cliente" value={clientId} onChange={(event) => setClientId(event.target.value)}>
          <option value="">Escolha o cliente…</option>
          {data.clients
            .filter((client) => !client.archived)
            .map((client) => (
              <option key={client.id} value={client.id}>
                {client.name}
              </option>
            ))}
        </SelectField>
      )}

      <div className="ds-form-grid">
        <SelectField
          label="Modelo"
          value={templateId}
          onChange={(event) => setTemplateId(event.target.value)}
        >
          {data.templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.name}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Título (opcional)"
          value={title}
          maxLength={160}
          placeholder="Contrato — nome do cliente"
          onChange={(event) => setTitle(event.target.value)}
        />
        <TextField
          label="Início da vigência"
          type="date"
          value={startsOn}
          onChange={(event) => setStartsOn(event.target.value)}
        />
        <TextField
          label="Fim da vigência"
          type="date"
          value={endsOn}
          onChange={(event) => setEndsOn(event.target.value)}
        />
      </div>
      <p className="ds-muted">
        O texto é preenchido com os dados do cliente e da proposta. Você revisa e ajusta antes de enviar.
      </p>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="ds-actions ds-actions--end">
        <Button onClick={() => void create()} loading={saving}>
          Gerar contrato
        </Button>
      </div>
    </Card>
  )
}

async function loadFormData(services: ContractsServices): Promise<Result<FormData>> {
  const { contracts, templates } = services
  const [proposals, clients, list] = await Promise.all([
    contracts.pendingProposals(),
    contracts.clientOptions(),
    templates.list(),
  ])
  if (!proposals.ok) return proposals
  if (!clients.ok) return clients
  if (!list.ok) return list
  return {
    ok: true,
    value: {
      proposals: proposals.value,
      clients: clients.value,
      templates: list.value.filter((t) => t.active),
    },
  }
}

export default function NewContractPage() {
  const services = useContracts()
  const [params] = useSearchParams()
  const { state } = useLoad(() => loadFormData(services), [services])

  return (
    <div className="ds-page">
      <PageHeader back={<Link to="/painel/contratos">← Contratos</Link>} title="Novo contrato" />
      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' && (
        <NewContractForm data={state.value} preset={params.get('proposta') ?? ''} />
      )}
    </div>
  )
}
