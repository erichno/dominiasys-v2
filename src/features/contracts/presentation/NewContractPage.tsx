import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ContractOriginFields } from './ContractOriginFields'
import { ContractParamsSection } from './ContractParamsSection'
import { useContracts } from './contracts-context'
import { InstallmentsSection } from './InstallmentsSection'
import { MilestonesEditor } from './MilestonesEditor'
import {
  loadFormData,
  missingCompanyData,
  resolveOrigin,
  type FormData,
  type OriginKind,
} from './new-contract-data'
import { EMPTY_MILESTONE, installmentSchedule, type Milestone } from '../domain/schedule'
import { paramsUsedBy, variablesIn } from '../domain/variables'
import { parseMoneyToCents } from '@/shared/kernel/money'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, Card, PageHeader, SelectField, Spinner, TextField } from '@/shared/ui'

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
    const origin = resolveOrigin(kind, proposalId, clientId)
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
      <ContractOriginFields
        data={data}
        kind={kind}
        onKindChange={setKind}
        proposalId={proposalId}
        onProposalChange={setProposalId}
        clientId={clientId}
        onClientChange={setClientId}
      />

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
        <ContractParamsSection
          params={params}
          valueOf={(param) => paramValue(param.key, defaultOf(param.key, param.defaultValue))}
          onChange={(key, text) => setEdited((current) => ({ ...current, [key]: text }))}
        />
      )}

      {usesMilestones && <MilestonesEditor milestones={milestones} onChange={setMilestones} />}

      {usesPayment && (
        <InstallmentsSection
          installments={installments}
          onInstallmentsChange={setInstallments}
          firstDueOn={firstDueOn}
          onFirstDueOnChange={setFirstDueOn}
          preview={preview}
        />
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
