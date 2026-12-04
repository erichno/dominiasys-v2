import { formatContractNumber, type Contract } from '../domain/contract'
import { formatIsoDate } from '@/shared/kernel/money'
import { Paper, RichText } from '@/shared/ui'

/**
 * O contrato como documento: o que se revisa, imprime e salva em PDF. As assinaturas fazem parte do texto do
 * modelo; aqui só se acrescenta o carimbo quando o contrato já foi assinado.
 */
export function ContractDocument({ contract, clientName }: { contract: Contract; clientName: string }) {
  return (
    <Paper className="ct-doc" aria-label={`Contrato ${formatContractNumber(contract.number)}`}>
      <header className="ct-doc__head">
        <p className="ds-paper-muted">{formatContractNumber(contract.number)}</p>
        <h1>{contract.title}</h1>
      </header>

      <RichText text={contract.body} />

      {contract.status === 'assinado' && (
        <p className="ct-doc__stamp">
          Assinado por <strong>{contract.signedBy}</strong> ({clientName}) em{' '}
          {formatIsoDate(contract.signedOn)}.
        </p>
      )}
    </Paper>
  )
}
