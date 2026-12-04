import type { TemplateRepository } from './ports'
import type { ProposalTemplate, ProposalTemplateDraft } from '../domain/template'
import { parseTemplateDraft } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface TemplateUseCases {
  list(): Promise<Result<ProposalTemplate[]>>
  get(id: string): Promise<Result<ProposalTemplate>>
  create(draft: ProposalTemplateDraft): Promise<Result<string>>
  update(id: string, draft: ProposalTemplateDraft): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

/** Casos de uso dos modelos de proposta. */
export function createTemplateUseCases(deps: { templates: TemplateRepository }): TemplateUseCases {
  const { templates } = deps
  return {
    list: () => templates.list(),
    get: (id) => templates.get(id),
    async create(draft) {
      const parsed = parseTemplateDraft(draft)
      return parsed.ok ? templates.create(parsed.value) : parsed
    },
    async update(id, draft) {
      const parsed = parseTemplateDraft(draft)
      return parsed.ok ? templates.update(id, parsed.value) : parsed
    },
    remove: (id) => templates.remove(id),
  }
}
