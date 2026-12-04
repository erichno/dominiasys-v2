import { Fragment } from 'react'
import { parseBlocks, parseInline, PLACEHOLDER_PATTERN, type Block } from '@/shared/kernel/template'

/** Texto com negrito (`**x**`) e os `[preencher: …]` em destaque, para não passarem despercebidos na revisão. */
function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((segment, index) => {
        const parts = segment.text.split(new RegExp(`(${PLACEHOLDER_PATTERN.source})`, 'g'))
        const content = parts.map((part, i) =>
          i % 2 === 1 ? (
            <mark key={i} className="ds-pending">
              {part}
            </mark>
          ) : (
            <Fragment key={i}>{part}</Fragment>
          ),
        )
        return segment.bold ? (
          <strong key={index}>{content}</strong>
        ) : (
          <Fragment key={index}>{content}</Fragment>
        )
      })}
    </>
  )
}

/** Quebras de linha de um parágrafo viram `<br>` (o texto é digitado com linhas curtas, como endereço). */
function Lines({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <>
      {lines.map((line, index) => (
        <Fragment key={index}>
          {index > 0 && <br />}
          <Inline text={line} />
        </Fragment>
      ))}
    </>
  )
}

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Renderiza o texto dos modelos (proposta e contrato) como React — nunca HTML de entrada. Sintaxe: `# ` título,
 * `- ` lista, `**negrito**`. Com `numbered`, os títulos ganham numeração "01", "02"… a partir de `startNumber`.
 */
export function RichText({
  text,
  numbered = false,
  startNumber = 1,
  headingLevel = 2,
}: {
  text: string
  numbered?: boolean
  startNumber?: number
  headingLevel?: 2 | 3
}) {
  const Heading = `h${headingLevel}` as const
  const blocks = parseBlocks(text)
  /** Número de cada título: conta os títulos anteriores, sem variável mutável na renderização. */
  const numberAt = (index: number) =>
    startNumber + blocks.slice(0, index).filter((b) => b.type === 'heading').length
  const render = (block: Block, index: number) => {
    if (block.type === 'heading') {
      return (
        <Heading
          key={index}
          className={numbered ? 'ds-rich__heading ds-rich__heading--numbered' : 'ds-rich__heading'}
        >
          {numbered && <span className="ds-rich__number">{pad(numberAt(index))}</span>}
          <Inline text={block.text} />
        </Heading>
      )
    }
    if (block.type === 'pagebreak') return <hr key={index} className="ds-rich__break" />
    if (block.type === 'list')
      return (
        <ul key={index} className="ds-rich__list">
          {block.items.map((item, i) => (
            <li key={i}>
              <Inline text={item} />
            </li>
          ))}
        </ul>
      )
    return (
      <p key={index} className="ds-rich__text">
        <Lines text={block.text} />
      </p>
    )
  }
  return <div className="ds-rich">{blocks.map(render)}</div>
}
