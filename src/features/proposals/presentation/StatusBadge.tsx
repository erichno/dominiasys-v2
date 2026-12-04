import { PROPOSAL_STATUS_LABELS, type ProposalStatus } from '../domain/proposal'
import { Badge } from '@/shared/ui'

const TONE: Record<ProposalStatus, 'neutral' | 'brand' | 'success' | 'danger'> = {
  rascunho: 'neutral',
  enviada: 'brand',
  aprovada: 'success',
  recusada: 'danger',
}

export function StatusBadge({ status, expired = false }: { status: ProposalStatus; expired?: boolean }) {
  return (
    <>
      <Badge tone={TONE[status]}>{PROPOSAL_STATUS_LABELS[status]}</Badge>
      {expired && <Badge tone="warning">Vencida</Badge>}
    </>
  )
}
