import { useId, type TextareaHTMLAttributes } from 'react'
import { splitTags, tagUses, type TagKind, type TagUse } from '@/shared/kernel/template-tags'
import type { ParamDef, VariableDef } from '@/shared/kernel/template'

const KIND_LABEL: Record<TagKind, string> = {
  variavel: 'Preenchida sozinha',
  parametro: 'Informada ao gerar',
  pendente: 'Dado manual',
  desconhecida: 'Não existe',
}

interface TagTextAreaProps extends Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'value'> {
  label: string
  hint?: string
  value: string
  catalog: readonly VariableDef[]
  params?: readonly ParamDef[]
  /** Liga o destaque das marcações `{{…}}` e `[preencher: …]`. Desligado, o campo é um texto comum. */
  highlight: boolean
}

/**
 * Campo de texto de modelo com as marcações em evidência. O destaque é desenhado POR TRÁS do campo (um
 * espelho com o mesmo texto, transparente, onde só as marcações têm fundo): o texto digitado não muda
 * e nada do destaque é salvo. O espelho define a altura, então o campo cresce com o texto, sem rolagem
 * interna para sincronizar.
 */
export function TagTextArea({
  label,
  hint,
  value,
  catalog,
  params = [],
  highlight,
  rows = 12,
  className,
  ...rest
}: TagTextAreaProps) {
  const id = useId()
  const pieces = splitTags(value, catalog, params)
  return (
    <div className="ds-field">
      <label className="ds-field__label" htmlFor={id}>
        {label}
      </label>
      <div
        className={['ds-tagarea', highlight ? 'ds-tagarea--on' : '', className].filter(Boolean).join(' ')}
        style={{ ['--tagarea-rows' as string]: rows }}
      >
        <div className="ds-tagarea__mirror" aria-hidden="true">
          {pieces.map((piece, index) =>
            piece.kind ? (
              <mark key={index} className={`ds-tag ds-tag--${piece.kind}`}>
                {piece.text}
              </mark>
            ) : (
              piece.text
            ),
          )}
          {/* Sem isto, uma última linha vazia não ocuparia altura no espelho. */}
          {'\n​'}
        </div>
        <textarea
          {...rest}
          id={id}
          className="ds-tagarea__input"
          value={value}
          spellCheck={false}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
      </div>
      {hint && (
        <p className="ds-field__hint" id={`${id}-hint`}>
          {hint}
        </p>
      )}
    </div>
  )
}

/** Legenda de cores + lista das marcações do texto (as com problema primeiro). */
export function TagLegend({
  text,
  catalog,
  params = [],
}: Pick<TagTextAreaProps, 'catalog' | 'params'> & { text: string }) {
  const uses: TagUse[] = tagUses(text, catalog, params)
  const broken = uses.filter((use) => use.kind === 'desconhecida')
  return (
    <section className="ds-taglegend" aria-label="Marcações do texto">
      <p className="ds-taglegend__keys">
        <strong>
          {uses.length === 0
            ? 'Nenhuma marcação no texto ainda.'
            : `${uses.length} marcaç${uses.length === 1 ? 'ão' : 'ões'} no texto.`}
        </strong>{' '}
        {(Object.keys(KIND_LABEL) as TagKind[]).map((kind) => (
          <span key={kind} className="ds-taglegend__key">
            <mark className={`ds-tag ds-tag--${kind}`}>{KIND_LABEL[kind]}</mark>
          </span>
        ))}
      </p>
      {broken.length > 0 && (
        <p className="ds-field__error" role="alert">
          {broken.length === 1 ? 'Esta marcação não existe' : 'Estas marcações não existem'} e sairia escrita
          como está no documento: {broken.map((use) => `{{${use.key}}}`).join(', ')}. Corrija ou apague.
        </p>
      )}
      {uses.length > 0 && (
        <ul className="ds-taglegend__list">
          {uses.map((use) => (
            <li key={use.key}>
              <mark className={`ds-tag ds-tag--${use.kind}`}>
                {use.kind === 'pendente' ? use.key : `{{${use.key}}}`}
              </mark>
              <span>{use.label || KIND_LABEL[use.kind]}</span>
              {use.count > 1 && <small>{use.count}×</small>}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
