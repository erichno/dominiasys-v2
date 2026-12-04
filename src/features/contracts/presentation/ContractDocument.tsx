import { formatContractNumber, type Contract } from '../domain/contract'
import { parseBlocks, PLACEHOLDER_PATTERN } from '../domain/variables'
import { formatIsoDate } from '@/shared/kernel/money'
import { Paper } from '@/shared/ui'

/** Texto com os `[preencher: …]` em destaque, para não passarem despercebidos na revisão. */
function Highlighted({ text }: { text: string }) {
  const parts = text.split(new RegExp(`(${PLACEHOLDER_PATTERN.source})`, 'g'))
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <mark key={index} className="ct-pending">
            {part}
          </mark>
        ) : (
          part
        ),
      )}
    </>
  )
}

/** O contrato como documento: o que se revisa, imprime e salva em PDF. */
export function ContractDocument({ contract, clientName }: { contract: Contract; clientName: string }) {
  return (
    <Paper className="ct-doc" aria-label={`Contrato ${formatContractNumber(contract.number)}`}>
      <header className="ct-doc__head">
        <p className="ds-paper-muted">{formatContractNumber(contract.number)}</p>
        <h1>{contract.title}</h1>
      </header>

      {parseBlocks(contract.body).map((block, index) => {
        if (block.type === 'heading') return <h2 key={index}>{block.text}</h2>
        if (block.type === 'list')
          return (
            <ul key={index}>
              {block.items.map((item, i) => (
                <li key={i}>
                  <Highlighted text={item} />
                </li>
              ))}
            </ul>
          )
        return (
          <p key={index} className="ct-doc__text">
            <Highlighted text={block.text} />
          </p>
        )
      })}

      <section className="ct-doc__signatures" aria-label="Assinaturas">
        {contract.status === 'assinado' ? (
          <p>
            Assinado por <strong>{contract.signedBy}</strong> ({clientName}) em{' '}
            {formatIsoDate(contract.signedOn)}.
          </p>
        ) : (
          <>
            <div>
              <span className="ct-doc__line" />
              <p>DOMÍNIA</p>
            </div>
            <div>
              <span className="ct-doc__line" />
              <p>{clientName}</p>
            </div>
          </>
        )}
      </section>
    </Paper>
  )
}
