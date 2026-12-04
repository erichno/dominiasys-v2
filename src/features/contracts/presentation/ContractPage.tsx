import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ContractDocument } from './ContractDocument'
import { StatusBadge } from './StatusBadge'
import { useContracts } from './contracts-context'
import {
  formatContractNumber,
  toContractDraft,
  type ClientOption,
  type Contract,
  type ContractDraft,
} from '../domain/contract'
import { isEditable } from '../domain/contract-rules'
import { pendingPlaceholders } from '../domain/variables'
import { useAccess } from '@/features/access-control'
import { centsToInput, formatCents, parseMoneyToCents, todayIso } from '@/shared/kernel/money'
import type { Result } from '@/shared/kernel/result'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Button, Card, PageHeader, Spinner, TextAreaField, TextField } from '@/shared/ui'

function DraftEditor({
  contract,
  onSave,
}: {
  contract: Contract
  onSave: (draft: ContractDraft) => Promise<string | null>
}) {
  const [draft, setDraft] = useState<ContractDraft>(toContractDraft(contract))
  const [value, setValue] = useState(centsToInput(contract.valueCents))
  const [monthly, setMonthly] = useState(centsToInput(contract.monthlyCents))
  const [message, setMessage] = useState<{ tone: 'success' | 'danger'; text: string } | null>(null)
  const [saving, setSaving] = useState(false)
  const set = (patch: Partial<ContractDraft>) => setDraft((current) => ({ ...current, ...patch }))
  const pending = useMemo(() => pendingPlaceholders(draft.body), [draft.body])

  async function save() {
    setMessage(null)
    const valueCents = parseMoneyToCents(value)
    const monthlyCents = parseMoneyToCents(monthly)
    if (valueCents === null || monthlyCents === null)
      return setMessage({ tone: 'danger', text: 'Valor inválido. Use o formato 1.500,00.' })
    setSaving(true)
    const problem = await onSave({ ...draft, valueCents, monthlyCents })
    setSaving(false)
    setMessage(problem ? { tone: 'danger', text: problem } : { tone: 'success', text: 'Contrato salvo.' })
  }

  return (
    <Card className="ct-section">
      <h2>Editar contrato</h2>
      <div className="ds-form-grid">
        <div className="ds-form-grid__wide">
          <TextField
            label="Título"
            value={draft.title}
            maxLength={160}
            onChange={(e) => set({ title: e.target.value })}
          />
        </div>
        <TextField
          label="Início da vigência"
          type="date"
          value={draft.startsOn}
          onChange={(e) => set({ startsOn: e.target.value })}
        />
        <TextField
          label="Fim da vigência"
          type="date"
          value={draft.endsOn}
          onChange={(e) => set({ endsOn: e.target.value })}
        />
        <TextField
          label="Valor inicial"
          value={value}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(e) => setValue(e.target.value)}
        />
        <TextField
          label="Valor mensal"
          value={monthly}
          inputMode="decimal"
          placeholder="0,00"
          onChange={(e) => setMonthly(e.target.value)}
        />
        <div className="ds-form-grid__wide">
          <TextAreaField
            className="ct-body"
            label="Texto do contrato"
            value={draft.body}
            rows={22}
            hint="Linha com “# ” vira título de cláusula; “- ” vira item de lista."
            onChange={(e) => set({ body: e.target.value })}
          />
        </div>
      </div>
      {pending.length > 0 && (
        <Alert tone="warning">
          Há {pending.length} campo(s) para preencher no texto (marcados como <code>[preencher: …]</code>). O
          contrato só pode ser enviado sem eles.
        </Alert>
      )}
      {message && <Alert tone={message.tone}>{message.text}</Alert>}
      <div className="ds-actions ds-actions--end">
        <Button onClick={() => void save()} loading={saving}>
          Salvar contrato
        </Button>
      </div>
    </Card>
  )
}

function SignCard({ onSign }: { onSign: (signedBy: string, signedOn: string) => Promise<void> }) {
  const [signedBy, setSignedBy] = useState('')
  const [signedOn, setSignedOn] = useState(todayIso())
  const [busy, setBusy] = useState(false)
  async function sign() {
    setBusy(true)
    await onSign(signedBy, signedOn)
    setBusy(false)
  }
  return (
    <Card className="ct-section ds-no-print">
      <h2>Registrar assinatura</h2>
      <div className="ds-form-grid">
        <TextField
          label="Quem assinou"
          value={signedBy}
          maxLength={120}
          placeholder="Nome de quem assinou pelo cliente"
          onChange={(e) => setSignedBy(e.target.value)}
        />
        <TextField
          label="Data da assinatura"
          type="date"
          value={signedOn}
          onChange={(e) => setSignedOn(e.target.value)}
        />
      </div>
      <p className="ds-muted">Depois de assinado, o contrato não pode mais ser alterado.</p>
      <div className="ds-actions ds-actions--end">
        <Button onClick={() => void sign()} loading={busy}>
          Registrar assinatura
        </Button>
      </div>
    </Card>
  )
}

function CancelCard({ onCancel }: { onCancel: (reason: string) => Promise<void> }) {
  const [reason, setReason] = useState('')
  const [open, setOpen] = useState(false)
  if (!open)
    return (
      <div className="ds-no-print">
        <Button variant="ghost" onClick={() => setOpen(true)}>
          Cancelar contrato…
        </Button>
      </div>
    )
  return (
    <Card className="ct-section ds-no-print">
      <h2>Cancelar contrato</h2>
      <TextAreaField
        label="Motivo do cancelamento"
        value={reason}
        rows={2}
        maxLength={1000}
        onChange={(e) => setReason(e.target.value)}
      />
      <div className="ds-actions ds-actions--end">
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Voltar
        </Button>
        <Button variant="danger" onClick={() => void onCancel(reason)}>
          Confirmar cancelamento
        </Button>
      </div>
    </Card>
  )
}

function ContractView({
  contract,
  clients,
  reload,
}: {
  contract: Contract
  clients: ClientOption[]
  reload: () => void
}) {
  const { contracts } = useContracts()
  const { policy } = useAccess()
  const canEdit = policy.can('contratos', 2)
  const [problem, setProblem] = useState<string | null>(null)
  const [preview, setPreview] = useState(false)
  const clientName = clients.find((c) => c.id === contract.clientId)?.name ?? 'Cliente removido'
  const editing = canEdit && isEditable(contract.status)

  async function run(action: () => Promise<Result<void>>) {
    setProblem(null)
    const result = await action()
    if (result.ok) reload()
    else setProblem(result.error.message)
  }

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/contratos">← Contratos</Link>}
        title={`${formatContractNumber(contract.number)} · ${contract.title}`}
        description={
          <>
            {clientName} · <StatusBadge status={contract.status} />
            {contract.valueCents > 0 && ` · ${formatCents(contract.valueCents)}`}
            {contract.monthlyCents > 0 && ` + ${formatCents(contract.monthlyCents)}/mês`}
          </>
        }
        actions={
          <>
            {editing && (
              <Button variant="ghost" onClick={() => setPreview((value) => !value)}>
                {preview ? 'Voltar à edição' : 'Ver como documento'}
              </Button>
            )}
            <Button variant="secondary" onClick={() => window.print()} disabled={editing && !preview}>
              Imprimir / PDF
            </Button>
            {editing && (
              <Button onClick={() => void run(() => contracts.send(contract.id))}>
                Enviar para assinatura
              </Button>
            )}
            {canEdit && contract.status === 'enviado' && (
              <Button variant="secondary" onClick={() => void run(() => contracts.reopen(contract.id))}>
                Reabrir para editar
              </Button>
            )}
          </>
        }
      />
      {problem && <Alert tone="danger">{problem}</Alert>}
      {contract.status === 'cancelado' && (
        <Alert tone="warning">
          <strong>Contrato cancelado.</strong> {contract.cancelReason}
        </Alert>
      )}

      {editing && !preview ? (
        <DraftEditor
          contract={contract}
          onSave={async (draft) => {
            const result = await contracts.update(contract.id, draft)
            if (!result.ok) return result.error.message
            reload()
            return null
          }}
        />
      ) : (
        <ContractDocument contract={contract} clientName={clientName} />
      )}

      {canEdit && contract.status === 'enviado' && (
        <SignCard
          onSign={(signedBy, signedOn) => run(() => contracts.sign(contract.id, { signedBy, signedOn }))}
        />
      )}
      {canEdit && (contract.status === 'rascunho' || contract.status === 'enviado') && (
        <CancelCard onCancel={(reason) => run(() => contracts.cancel(contract.id, reason))} />
      )}
    </div>
  )
}

export default function ContractPage() {
  const { id = '' } = useParams()
  const { contracts } = useContracts()
  const { state, reload } = useLoad(async () => {
    const [contract, clients] = await Promise.all([contracts.get(id), contracts.clientOptions()])
    if (!contract.ok) return contract
    if (!clients.ok) return clients
    return { ok: true as const, value: { contract: contract.value, clients: clients.value } }
  }, [contracts, id])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error')
    return (
      <div className="ds-page">
        <Alert tone="danger">{state.message}</Alert>
        <Link className="ds-link" to="/painel/contratos">
          ← Voltar para contratos
        </Link>
      </div>
    )
  return <ContractView contract={state.value.contract} clients={state.value.clients} reload={reload} />
}
