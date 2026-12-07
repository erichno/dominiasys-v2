import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useContracts } from './contracts-context'
import type { ContractTemplate, ContractTemplateDraft } from '../domain/contract'
import { toTemplateDraft } from '../domain/contract'
import { STARTER_TEMPLATES, type StarterTemplate } from '../domain/starter-template'
import { PARAMS, VARIABLES } from '../domain/variables'
import { useAccess } from '@/features/access-control'
import { TemplateEditor } from '@/features/template-assistant'
import { formatIsoDate } from '@/shared/kernel/money'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/shared/ui'

const NEW_TEMPLATE: ContractTemplateDraft = { name: '', description: '', body: '', active: true }
const toDraft = (starter: StarterTemplate): ContractTemplateDraft => ({
  name: starter.name,
  description: starter.description,
  body: starter.body,
  active: true,
})

/** O que muda no editor de modelos de contrato (o editor em si é o do assistente de modelos). */
const EDITOR = {
  kind: 'contrato',
  catalog: VARIABLES,
  params: PARAMS,
  activeLabel: 'Modelo ativo (aparece ao gerar contratos)',
  textHint:
    '“# ” vira título de cláusula; “- ” vira lista; **negrito**; “---” quebra a página. Use [preencher: …] onde o dado for manual.',
  startersHint: 'Ou parta de um texto pronto (revise com o jurídico):',
} as const

export default function TemplatesPage() {
  const { templates } = useContracts()
  const { policy } = useAccess()
  const canEdit = policy.can('contratos', 2)
  const { state, reload } = useLoad(() => templates.list(), [templates])
  /** `null` = nada aberto; `'new'` = criando; senão, o id do modelo em edição. */
  const [open, setOpen] = useState<string | null>(null)
  /** Texto de partida escolhido (muda a `key` do editor para recarregar o formulário). */
  const [starter, setStarter] = useState<StarterTemplate | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  async function remove(template: ContractTemplate) {
    if (!window.confirm(`Excluir o modelo “${template.name}”? Contratos já gerados não mudam.`)) return
    const result = await templates.remove(template.id)
    if (result.ok) reload()
    else setProblem(result.error.message)
  }

  const close = () => {
    setOpen(null)
    setStarter(null)
  }

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/contratos">← Contratos</Link>}
        title="Modelos de contrato"
        description="Textos-base com variáveis (como {{cliente_nome}}) que são preenchidas ao gerar cada contrato."
        actions={canEdit && open === null && <Button onClick={() => setOpen('new')}>Novo modelo</Button>}
      />
      {problem && <Alert tone="danger">{problem}</Alert>}

      {open === 'new' && (
        <TemplateEditor
          {...EDITOR}
          key={starter?.name ?? 'blank'}
          initial={starter ? toDraft(starter) : NEW_TEMPLATE}
          submitLabel="Criar modelo"
          starters={STARTER_TEMPLATES}
          onUseStarter={setStarter}
          onCancel={close}
          onSubmit={async (draft) => {
            const result = await templates.create(draft)
            if (!result.ok) return result.error.message
            close()
            reload()
            return null
          }}
        />
      )}

      {state.status === 'loading' && <Spinner />}
      {state.status === 'error' && <Alert tone="danger">{state.message}</Alert>}
      {state.status === 'ready' &&
        (state.value.length === 0 ? (
          open !== 'new' && (
            <EmptyState title="Nenhum modelo ainda">
              {canEdit
                ? 'Crie o primeiro modelo — dá para partir de um texto pronto.'
                : 'Ainda não há modelos.'}
            </EmptyState>
          )
        ) : (
          <ul className="ct-templates">
            {state.value.map((template) =>
              open === template.id ? (
                <li key={template.id}>
                  <TemplateEditor
                    {...EDITOR}
                    initial={toTemplateDraft(template)}
                    submitLabel="Salvar modelo"
                    onCancel={close}
                    onSubmit={async (draft) => {
                      const result = await templates.update(template.id, draft)
                      if (!result.ok) return result.error.message
                      close()
                      reload()
                      return null
                    }}
                  />
                </li>
              ) : (
                <li key={template.id}>
                  <Card className="ct-template">
                    <div>
                      <strong>{template.name}</strong>{' '}
                      {!template.active && <Badge tone="neutral">Desativado</Badge>}
                      {template.description && <div className="ds-muted">{template.description}</div>}
                      <div className="ds-muted">Atualizado em {formatIsoDate(template.updatedAt)}</div>
                    </div>
                    {canEdit && (
                      <div className="ds-actions">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setOpen(template.id)}
                          aria-label={`Editar ${template.name}`}
                        >
                          Editar
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => void remove(template)}
                          aria-label={`Excluir ${template.name}`}
                        >
                          Excluir
                        </Button>
                      </div>
                    )}
                  </Card>
                </li>
              ),
            )}
          </ul>
        ))}
    </div>
  )
}
