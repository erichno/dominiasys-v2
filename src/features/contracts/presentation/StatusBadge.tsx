import { CONTRACT_STATUS_LABELS, type ContractStatus } from '../domain/contract'
import { Badge } from '@/shared/ui'

const TONE: Record<ContractStatus, 'neutral' | 'brand' | 'success' | 'danger'> = {
  rascunho: 'neutral',
  enviado: 'brand',
  assinado: 'success',
  cancelado: 'danger',
}

export const StatusBadge = ({ status }: { status: ContractStatus }) => (
  <Badge tone={TONE[status]}>{CONTRACT_STATUS_LABELS[status]}</Badge>
)
