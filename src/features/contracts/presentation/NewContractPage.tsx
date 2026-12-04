import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useContracts } from './contracts-context'
import type { ContractOrigin } from '../application/contract-use-cases'
import type { ContractsServices } from '../application/services'
import type { ClientOption, ContractTemplate } from '../domain/contract'
import { EMPTY_MILESTONE, installmentSchedule, type Milestone } from '../domain/schedule'
import type { ProposalOption } from '../domain/source'
import { paramsUsedBy, variablesIn } from '../domain/variables'
import { formatProposalOption } from './format'
import { formatCents, formatIsoDate, parseMoneyToCents } from '@/shared/kernel/money'
import type { CompanySnapshot } from '@/shared/kernel/party-values'
import type { Result } from '@/shared/kernel/result'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, Card, PageHeader, SelectField, Spinner, TextAreaField, TextField } from '@/shared/ui'

type OriginKind = 'proposal' | 'client'

interface FormData {
  proposals: ProposalOption[]
  clients: ClientOption[]
  templates: ContractTemplate[]
  /** `null` quando não foi possível ler o perfil (o aviso de dados faltando só não aparece). */
  company: CompanySnapshot | null
}

/** Dados da Domínia que o contrato sempre usa; se faltam, o texto sai com “preencher”. */
function missingCompanyData(company: CompanySnapshot): string[] {
  const missing: string[] = []
  if (!company.legalName) missing.push('razão social')
  if (!company.document) missing.push('CNPJ')
  if (!company.street) missing.push('endereço')
  if (!company.repName || !company.repDocument) missing.push('representante legal')
  return missing
}

/** Marcos do contrato: um bloco por etapa, com nome, o que se faz e o que se entrega. */
function MilestonesEditor({
  milestones,
  onChange,
}: {
  milestones: Milestone[]
  onChange: (next: Milestone[]) => void
}) {
  const patch = (index: number, change: Partial<Milestone>) =>
    onChange(milestones.map((m, i) => (i === index ? { ...m, ...change } : m)))
  return (
    <section className="ct-section" aria-label="Marcos">
      <h3 className="ct-subtitle">Marcos de entrega</h3>
      <p className="ds-muted">O modelo usa os marcos nos anexos. Linhas em branco são ignoradas.</p>
      <ul className="ct-milestones">
        {milestones.map((milestone, index) => (
          <li key={index} className="ct-milestone">
            <div className="ct-milestone__head">
              <TextField
                label={`Marco ${index + 1} — nome`}
                value={milestone.name}
                maxLength={120}
                onChange={(e) => patch(index, { name: e.target.value })}
              />
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover marco ${index + 1}`}
                onClick={() => onChange(milestones.filter((_, i) => i !== index))}
              >
                Remover
              </Button>
            </div>
            <TextAreaField
              label={`Marco ${index + 1} — o que será feito`}
              value={milestone.description}
              rows={2}
              onChange={(e) => patch(index, { description: e.target.value })}
            />
            <TextAreaField
              label={`Marco ${index + 1} — o que será entregue`}
              value={milestone.delivery}
              rows={2}
              onChange={(e) => patch(index, { delivery: e.target.value })}
            />
          </li>
        ))}
      </ul>
      <div className="ds-actions">
        <Button variant="ghost" onClick={() => onChange([...milestones, EMPTY_MILESTONE])}>
          Adicionar marco
        </Button>
      </div>
    </section>
  )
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
  /** Parâmetros editados; o que não foi tocado usa o padrão do catálogo (e o foro, a cidade da Domínia). */
  const [edited, setEdited] = useState<Record<string, string>>({})
  const [milestones, setMilestones] = useState<Milestone[]>([EMPTY_MILESTONE])
  const [installments, setInstallments] = useState('1')
  const [firstDueOn, setFirstDueOn] = useState('')
  const [manualTotal, setManualTotal] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const template = data.templates.find((t) => t.id === templateId)
  const used = useMemo(() => new Set(template ? variablesIn(template.body) : []), [template])
  const params = useMemo(() => (template ? paramsUsedBy(template.body) : []), [template])
  const usesMilestones = [...used].some((key) => key.startsWith('marcos_'))
  const usesPayment = [...used].some((key) => key.startsWith('pagamento_'))
  const missing = data.company ? missingCompanyData(data.company) : []
  const paramValue = (key: string, fallback: string) => edited[key] ?? fallback
  const defaultOf = (key: string, fallback: string) =>
    key === 'param_foro' ? (data.company?.city ?? '') : fallback
  const manualCents = manualTotal.trim() === '' ? 0 : parseMoneyToCents(manualTotal)
  const preview = useMemo(() => {
    const count = Number(installments)
    if (!usesPayment || !Number.isInteger(count) || count < 1 || count > 120 || !firstDueOn) return []
    const total = manualCents ?? 0
    return kind === 'client' ? installmentSchedule(total, { installments: count, firstDueOn }) : []
  }, [usesPayment, installments, firstDueOn, manualCents, kind])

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
    if (manualCents === null) return setError('Valor total inválido. Use o formato 1.500,00.')
    if (usesPayment && !firstDueOn) return setError('Informe o primeiro vencimento das parcelas.')
    const filled = Object.fromEntries(
      params.map((param) => [param.key, paramValue(param.key, defaultOf(param.key, param.defaultValue))]),
    )
    setSaving(true)
    const result = await contracts.create({
      origin,
      templateId,
      title,
      startsOn,
      endsOn,
      params: filled,
      milestones: usesMilestones ? milestones : [],
      payment: usesPayment ? { installments: Number(installments), firstDueOn } : null,
      manualTotalCents: kind === 'client' ? manualCents : 0,
    })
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
      {missing.length > 0 && (
        <Alert tone="warning">
          Faltam dados da Domínia no perfil da empresa ({missing.join(', ')}). O contrato sairá com campos
          “preencher”.{' '}
          <Link className="ds-link" to="/painel/empresa">
            Completar o perfil
          </Link>
        </Alert>
      )}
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

      {kind === 'client' && (
        <TextField
          label="Valor total (R$)"
          inputMode="decimal"
          value={manualTotal}
          placeholder="0,00"
          hint="Sem proposta, o valor entra aqui; ele alimenta o valor por extenso e as parcelas."
          onChange={(event) => setManualTotal(event.target.value)}
        />
      )}

      {params.length > 0 && (
        <section className="ct-section" aria-label="Parâmetros do contrato">
          <h3 className="ct-subtitle">Dados deste contrato</h3>
          <div className="ds-form-grid">
            {params.map((param) => {
              const value = paramValue(param.key, defaultOf(param.key, param.defaultValue))
              const onChange = (text: string) => setEdited((current) => ({ ...current, [param.key]: text }))
              return param.kind === 'longtext' ? (
                <div key={param.key} className="ds-form-grid__wide">
                  <TextAreaField
                    label={param.label}
                    value={value}
                    rows={2}
                    hint={param.hint}
                    onChange={(e) => onChange(e.target.value)}
                  />
                </div>
              ) : (
                <TextField
                  key={param.key}
                  label={param.label}
                  value={value}
                  hint={param.hint}
                  inputMode={param.kind === 'text' ? undefined : 'decimal'}
                  onChange={(e) => onChange(e.target.value)}
                />
              )
            })}
          </div>
        </section>
      )}

      {usesMilestones && <MilestonesEditor milestones={milestones} onChange={setMilestones} />}

      {usesPayment && (
        <section className="ct-section" aria-label="Parcelas">
          <h3 className="ct-subtitle">Pagamento parcelado</h3>
          <div className="ds-form-grid">
            <TextField
              label="Quantidade de parcelas"
              type="number"
              min={1}
              max={120}
              value={installments}
              onChange={(e) => setInstallments(e.target.value)}
            />
            <TextField
              label="Primeiro vencimento"
              type="date"
              value={firstDueOn}
              onChange={(e) => setFirstDueOn(e.target.value)}
            />
          </div>
          {preview.length > 0 && (
            <ol className="ct-schedule" aria-label="Cronograma de parcelas">
              {preview.map((item) => (
                <li key={item.number}>
                  {formatIsoDate(item.dueOn)} — {formatCents(item.cents)}
                </li>
              ))}
            </ol>
          )}
          <p className="ds-muted">As parcelas dividem o valor total da proposta em meses consecutivos.</p>
        </section>
      )}

      <p className="ds-muted">
        O texto é preenchido com os dados do cliente, da Domínia e da proposta. Você revisa e ajusta antes de
        enviar.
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
  const [proposals, clients, list, company] = await Promise.all([
    contracts.pendingProposals(),
    contracts.clientOptions(),
    templates.list(),
    contracts.companyProfile(),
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
      company: company.ok ? company.value : null,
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
