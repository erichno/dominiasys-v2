import { formatProposalOption } from './format'
import type { OriginKind, FormData } from './new-contract-data'
import { SelectField } from '@/shared/ui'

/** Origem do contrato: uma proposta aprovada ou só o cliente (contrato avulso). */
export function ContractOriginFields({
  data,
  kind,
  onKindChange,
  proposalId,
  onProposalChange,
  clientId,
  onClientChange,
}: {
  data: FormData
  kind: OriginKind
  onKindChange: (kind: OriginKind) => void
  proposalId: string
  onProposalChange: (id: string) => void
  clientId: string
  onClientChange: (id: string) => void
}) {
  return (
    <>
      <fieldset className="ct-origin">
        <legend>Origem do contrato</legend>
        <label className="ds-check">
          <input
            type="radio"
            name="origin"
            checked={kind === 'proposal'}
            onChange={() => onKindChange('proposal')}
          />
          A partir de uma proposta aprovada
        </label>
        <label className="ds-check">
          <input
            type="radio"
            name="origin"
            checked={kind === 'client'}
            onChange={() => onKindChange('client')}
          />
          Contrato avulso (só o cliente)
        </label>
      </fieldset>

      {kind === 'proposal' ? (
        <SelectField
          label="Proposta aprovada"
          value={proposalId}
          hint={data.proposals.length > 0 ? undefined : 'Nenhuma proposta aprovada sem contrato.'}
          onChange={(event) => onProposalChange(event.target.value)}
        >
          <option value="">Escolha a proposta…</option>
          {data.proposals.map((proposal) => (
            <option key={proposal.id} value={proposal.id}>
              {formatProposalOption(proposal)}
            </option>
          ))}
        </SelectField>
      ) : (
        <SelectField
          label="Cliente"
          value={clientId}
          onChange={(event) => onClientChange(event.target.value)}
        >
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
    </>
  )
}
