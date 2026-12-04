import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useProposals } from './proposals-context'
import { TemplateEditor } from './TemplateEditor'
import { STARTER_PROPOSAL_TEMPLATE_BODY, STARTER_PROPOSAL_TEMPLATE_NAME } from '../domain/starter-template'
import { toTemplateDraft, type ProposalTemplate, type ProposalTemplateDraft } from '../domain/template'
import { useAccess } from '@/features/access-control'
import { formatIsoDate } from '@/shared/kernel/money'
import { useLoad } from '@/shared/kernel/use-load'
import { Alert, Badge, Button, Card, EmptyState, PageHeader, Spinner } from '@/shared/ui'

const NEW_TEMPLATE: ProposalTemplateDraft = { name: '', description: '', body: '', active: true }
const STARTER: ProposalTemplateDraft = {
  name: STARTER_PROPOSAL_TEMPLATE_NAME,
  description: 'Condições gerais, limites e contratação de um serviço mensal. Ajuste ao seu caso.',
  body: STARTER_PROPOSAL_TEMPLATE_BODY,
  active: true,
}

export default function TemplatesPage() {
  const { templates } = useProposals()
  const { policy } = useAccess()
  const canEdit = policy.can('propostas', 2)
  const { state, reload } = useLoad(() => templates.list(), [templates])
  /** `null` = nada aberto; `'new'` = criando; senão, o id do modelo em edição. */
  const [open, setOpen] = useState<string | null>(null)
  const [starter, setStarter] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)

  async function remove(template: ProposalTemplate) {
    if (!window.confirm(`Excluir o modelo “${template.name}”? Propostas já montadas não mudam.`)) return
    const result = await templates.remove(template.id)
    if (result.ok) reload()
    else setProblem(result.error.message)
  }

  const close = () => {
    setOpen(null)
    setStarter(false)
  }

  return (
    <div className="ds-page">
      <PageHeader
        back={<Link to="/painel/propostas">← Propostas</Link>}
        title="Modelos de proposta"
        description="Textos-base com variáveis (como {{cliente_nome}}) que são preenchidas ao montar cada proposta."
        actions={canEdit && open === null && <Button onClick={() => setOpen('new')}>Novo modelo</Button>}
      />
      {problem && <Alert tone="danger">{problem}</Alert>}

      {open === 'new' && (
        <TemplateEditor
          key={starter ? 'starter' : 'blank'}
          initial={starter ? STARTER : NEW_TEMPLATE}
          submitLabel="Criar modelo"
          onUseStarter={starter ? undefined : () => setStarter(true)}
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
          <ul className="pr-templates">
            {state.value.map((template) =>
              open === template.id ? (
                <li key={template.id}>
                  <TemplateEditor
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
                  <Card className="pr-template">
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
