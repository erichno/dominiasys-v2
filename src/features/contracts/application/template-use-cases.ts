import type { TemplateRepository } from './ports'
import type { ContractTemplate, ContractTemplateDraft } from '../domain/contract'
import { parseTemplateDraft } from '../domain/validation'
import type { Result } from '@/shared/kernel/result'

export interface TemplateUseCases {
  list(): Promise<Result<ContractTemplate[]>>
  get(id: string): Promise<Result<ContractTemplate>>
  create(draft: ContractTemplateDraft): Promise<Result<string>>
  update(id: string, draft: ContractTemplateDraft): Promise<Result<void>>
  remove(id: string): Promise<Result<void>>
}

/** Casos de uso dos modelos de contrato. */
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
