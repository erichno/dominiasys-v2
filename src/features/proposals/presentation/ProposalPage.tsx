import { useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ProposalDocument } from './ProposalDocument'
import { ProposalEditor } from './ProposalEditor'
import { StatusBadge } from './StatusBadge'
import { useProposals } from './proposals-context'
import {
  EMPTY_PROPOSAL_DRAFT,
  formatProposalNumber,
  toProposalDraft,
  type ClientOption,
  type Proposal,
} from '../domain/proposal'
import { isEditable, isExpired } from '../domain/status-rules'
import { useAccess } from '@/features/access-control'
import { todayIso } from '@/shared/kernel/money'
import { useLoad } from '@/shared/kernel/use-load'
import type { Result } from '@/shared/kernel/result'
import { Alert, Button, Card, PageHeader, Spinner, TextAreaField } from '@/shared/ui'

function DecisionCard({ onDecide }: { onDecide: (approved: boolean, note: string) => Promise<void> }) {
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  async function decide(approved: boolean) {
    setBusy(true)
    await onDecide(approved, note)
    setBusy(false)
  }
  return (
    <Card className="pr-section ds-no-print">
      <h2>Resposta do cliente</h2>
      <TextAreaField
        label="Anotação (opcional)"
        value={note}
        rows={2}
        maxLength={1000}
        hint="Ex.: aceite por e-mail em 04/12, ou o motivo da recusa."
        onChange={(event) => setNote(event.target.value)}
      />
      <div className="ds-actions ds-actions--end">
        <Button variant="danger" onClick={() => void decide(false)} disabled={busy}>
          Registrar recusa
        </Button>
        <Button onClick={() => void decide(true)} disabled={busy}>
          Registrar aprovação
        </Button>
      </div>
    </Card>
  )
}

function ProposalView({
  proposal,
  clients,
  reload,
}: {
  proposal: Proposal
  clients: ClientOption[]
  reload: () => void
}) {
  const { proposals } = useProposals()
  const { policy } = useAccess()
  const navigate = useNavigate()
  const canEdit = policy.can('propostas', 2)
  const [problem, setProblem] = useState<string | null>(null)
  const clientName = clients.find((c) => c.id === proposal.clientId)?.name ?? 'Cliente removido'

  async function run(action: () => Promise<Result<void>>, then: () => void = reload) {
    setProblem(null)
    const result = await action()
    if (result.ok) then()
    else setProblem(result.error.message)
  }

  const editing = isEditable(proposal.status) && canEdit
  const actions = (
    <>
      {!editing && (
        <Button variant="secondary" onClick={() => window.print()}>
          Imprimir / PDF
        </Button>
      )}
      {canEdit && proposal.status === 'enviada' && (
        <Button variant="secondary" onClick={() => void run(() => proposals.reopen(proposal.id))}>
          Reabrir para editar
        </Button>
      )}
      {canEdit && proposal.status === 'recusada' && (
        <Button variant="secondary" onClick={() => void run(() => proposals.reopen(proposal.id))}>
          Reabrir como rascunho
        </Button>
      )}
      {canEdit && proposal.status === 'rascunho' && (
        <Button
          variant="ghost"
          onClick={() => {
            if (window.confirm(`Excluir o rascunho “${proposal.title}”?`))
              void run(
                () => proposals.remove(proposal.id),
                () => navigate('/painel/propostas'),
              )
          }}
        >
          Excluir rascunho
        </Button>
      )}
      {proposal.status === 'aprovada' && policy.can('contratos', 2) && (
        <Link className="ds-link" to={`/painel/contratos/novo?proposta=${proposal.id}`}>
          Gerar contrato →
        </Link>
      )}
    </>
  )

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/propostas">← Propostas</Link>}
        title={`${formatProposalNumber(proposal.number)} · ${proposal.title}`}
        description={
          <>
            {clientName} ·{' '}
            <StatusBadge
              status={proposal.status}
              expired={isExpired(proposal.status, proposal.validUntil, todayIso())}
            />
          </>
        }
        actions={actions}
      />
      {problem && <Alert tone="danger">{problem}</Alert>}
      {proposal.decisionNote && (
        <Alert tone="info">
          <strong>Anotação:</strong> {proposal.decisionNote}
        </Alert>
      )}

      {editing ? (
        <ProposalEditor
          initial={toProposalDraft(proposal)}
          clients={clients}
          onSubmit={async (draft, send) => {
            const saved = await proposals.save(proposal.id, draft)
            if (!saved.ok) return saved.error.message
            if (send) {
              const sent = await proposals.send(proposal.id)
              if (!sent.ok) return `Proposta salva, mas não enviada: ${sent.error.message}`
            }
            reload()
            return null
          }}
        />
      ) : (
        <>
          <ProposalDocument proposal={proposal} clientName={clientName} />
          {canEdit && proposal.status === 'enviada' && (
            <DecisionCard
              onDecide={(approved, note) =>
                run(() =>
                  approved ? proposals.approve(proposal.id, note) : proposals.decline(proposal.id, note),
                )
              }
            />
          )}
        </>
      )}
    </div>
  )
}

function NewProposal({ clients }: { clients: ClientOption[] }) {
  const { proposals } = useProposals()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  // Depois de criada, a proposta passa a ser atualizada (e não criada de novo) se o envio falhar.
  const createdId = useRef<string | null>(null)
  const preset = params.get('cliente') ?? ''
  return (
    <div className="ds-page">
      <PageHeader back={<Link to="/painel/propostas">← Propostas</Link>} title="Nova proposta" />
      <ProposalEditor
        initial={{ ...EMPTY_PROPOSAL_DRAFT, clientId: clients.some((c) => c.id === preset) ? preset : '' }}
        clients={clients}
        onSubmit={async (draft, send) => {
          const saved = await proposals.save(createdId.current, draft)
          if (!saved.ok) return saved.error.message
          createdId.current = saved.value
          if (send) {
            const sent = await proposals.send(saved.value)
            if (!sent.ok) return `Proposta salva como rascunho, mas não enviada: ${sent.error.message}`
          }
          navigate(`/painel/propostas/${saved.value}`)
          return null
        }}
      />
    </div>
  )
}

export default function ProposalPage() {
  const { id } = useParams()
  const { proposals } = useProposals()
  const { policy } = useAccess()
  const { state, reload } = useLoad(async () => {
    const [proposal, clients] = await Promise.all([
      id ? proposals.get(id) : Promise.resolve(undefined),
      proposals.clientOptions(),
    ])
    if (proposal && !proposal.ok) return proposal
    if (!clients.ok) return clients
    return { ok: true as const, value: { proposal: proposal?.value ?? null, clients: clients.value } }
  }, [proposals, id])

  if (state.status === 'loading') return <Spinner />
  if (state.status === 'error')
    return (
      <div className="ds-page">
        <Alert tone="danger">{state.message}</Alert>
        <Link className="ds-link" to="/painel/propostas">
          ← Voltar para propostas
        </Link>
      </div>
    )
  const { proposal, clients } = state.value
  if (!proposal) {
    return policy.can('propostas', 2) ? (
      <NewProposal clients={clients} />
    ) : (
      <Alert tone="danger">Você não tem permissão para criar propostas.</Alert>
    )
  }
  return <ProposalView proposal={proposal} clients={clients} reload={reload} />
}
