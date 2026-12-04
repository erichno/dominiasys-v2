/** Modelo de proposta: texto-base com `{{variáveis}}`, aplicado ao montar cada proposta. */
export interface ProposalTemplateDraft {
  readonly name: string
  readonly description: string
  readonly body: string
  readonly active: boolean
}

export interface ProposalTemplate extends ProposalTemplateDraft {
  readonly id: string
  readonly updatedAt: string
}

export const toTemplateDraft = (template: ProposalTemplate): ProposalTemplateDraft => ({
  name: template.name,
  description: template.description,
  body: template.body,
  active: template.active,
})
