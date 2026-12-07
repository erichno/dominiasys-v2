import type { ParamDef } from '../domain/variables'
import { TextAreaField, TextField } from '@/shared/ui'

/** Parâmetros que o modelo escolhido pede (cenário, foro, prazos…), com o valor atual de cada um. */
export function ContractParamsSection({
  params,
  valueOf,
  onChange,
}: {
  params: readonly ParamDef[]
  valueOf: (param: ParamDef) => string
  onChange: (key: string, text: string) => void
}) {
  return (
    <section className="ct-section" aria-label="Parâmetros do contrato">
      <h3 className="ct-subtitle">Dados deste contrato</h3>
      <div className="ds-form-grid">
        {params.map((param) =>
          param.kind === 'longtext' ? (
            <div key={param.key} className="ds-form-grid__wide">
              <TextAreaField
                label={param.label}
                value={valueOf(param)}
                rows={2}
                hint={param.hint}
                onChange={(e) => onChange(param.key, e.target.value)}
              />
            </div>
          ) : (
            <TextField
              key={param.key}
              label={param.label}
              value={valueOf(param)}
              hint={param.hint}
              inputMode={param.kind === 'text' ? undefined : 'decimal'}
              onChange={(e) => onChange(param.key, e.target.value)}
            />
          ),
        )}
      </div>
    </section>
  )
}
