import type { TemplateRepository } from '../application/ports'
import type { ContractTemplate, ContractTemplateDraft } from '../domain/contract'
import { TEMPLATE_COLUMNS, toTemplate, toTemplateRow, type TemplateRow } from './rows'
import { fromQuery, fromWrite } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export class SupabaseTemplateRepository implements TemplateRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(): Promise<Result<ContractTemplate[]>> {
    const rows = fromQuery(
      await this.client
        .from('contract_templates')
        .select(TEMPLATE_COLUMNS)
        .order('name')
        .returns<TemplateRow[]>(),
    )
    return rows.ok ? ok(rows.value.map(toTemplate)) : rows
  }

  async get(id: string): Promise<Result<ContractTemplate>> {
    const found = fromQuery(
      await this.client
        .from('contract_templates')
        .select(TEMPLATE_COLUMNS)
        .eq('id', id)
        .maybeSingle<TemplateRow>(),
    )
    if (!found.ok) return found
    return found.value
      ? ok(toTemplate(found.value))
      : err(appError('template-not-found', 'Modelo não encontrado.'))
  }

  async create(draft: ContractTemplateDraft): Promise<Result<string>> {
    const created = fromQuery(
      await this.client
        .from('contract_templates')
        .insert(toTemplateRow(draft))
        .select('id')
        .single<{ id: string }>(),
    )
    return created.ok ? ok(created.value.id) : created
  }

  async update(id: string, draft: ContractTemplateDraft): Promise<Result<void>> {
    return fromWrite(
      await this.client.from('contract_templates').update(toTemplateRow(draft)).eq('id', id).select('id'),
    )
  }

  async remove(id: string): Promise<Result<void>> {
    return fromWrite(await this.client.from('contract_templates').delete().eq('id', id).select('id'))
  }
}
