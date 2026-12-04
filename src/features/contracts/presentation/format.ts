import type { ProposalOption } from '../domain/source'

/** "PROP-0007 · Portal do cliente (Acme Ltda)". */
export const formatProposalOption = (proposal: ProposalOption): string =>
  `PROP-${String(proposal.number).padStart(4, '0')} · ${proposal.title} (${proposal.clientName})`
