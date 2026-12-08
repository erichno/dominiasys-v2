import type { ClientDirectory, ProposalRepository, ProposalSources } from '../application/ports'
import type { ClientOption, Proposal, ProposalDraft, ProposalStatus } from '../domain/proposal'
import {
  itemIdAt,
  PROPOSAL_COLUMNS,
  toClientOption,
  toProposal,
  toSaveFields,
  toSaveItems,
  type ClientOptionRow,
  type ProposalRow,
} from './rows'
import {
  clientFromJson,
  companyFromJson,
  type ClientSnapshot,
  type CompanySnapshot,
} from '@/shared/kernel/party-values'
import { fromQuery, fromWrite, readAll } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

export class SupabaseProposalRepository implements ProposalRepository, ClientDirectory, ProposalSources {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(): Promise<Result<Proposal[]>> {
    const rows = await readAll<ProposalRow>((from, to) =>
      this.client
        .from('proposals')
        .select(PROPOSAL_COLUMNS)
        .order('number', { ascending: false })
        .range(from, to)
        .returns<ProposalRow[]>(),
    )
    return rows.ok ? ok(rows.value.map(toProposal)) : rows
  }

  async get(id: string): Promise<Result<Proposal>> {
    const found = fromQuery(
      await this.client.from('proposals').select(PROPOSAL_COLUMNS).eq('id', id).maybeSingle<ProposalRow>(),
    )
    if (!found.ok) return found
    return found.value
      ? ok(toProposal(found.value))
      : err(appError('proposal-not-found', 'Proposta não encontrada.'))
  }

  async save(id: string | null, draft: ProposalDraft): Promise<Result<string>> {
    const saved = fromQuery(
      await this.client.rpc('proposal_save', {
        p_id: id,
        p_fields: toSaveFields(draft),
        p_items: toSaveItems(draft.items),
      }),
    )
    return saved.ok ? ok(saved.value as string) : saved
  }

  async setStatus(id: string, status: ProposalStatus, decisionNote?: string): Promise<Result<void>> {
    const changes = decisionNote === undefined ? { status } : { status, decision_note: decisionNote }
    return fromWrite(await this.client.from('proposals').update(changes).eq('id', id).select('id'))
  }

  async approve(id: string, decisionNote: string, chosenPosition: number | null): Promise<Result<void>> {
    let chosenItemId: string | null = null
    if (chosenPosition !== null) {
      const found = fromQuery(
        await this.client.from('proposals').select(PROPOSAL_COLUMNS).eq('id', id).maybeSingle<ProposalRow>(),
      )
      if (!found.ok) return found
      chosenItemId = found.value ? itemIdAt(found.value.proposal_items, chosenPosition) : null
      if (chosenItemId === null)
        return err(appError('plan-required', 'Escolha qual plano o cliente aprovou.'))
    }
    const changes = { status: 'aprovada', decision_note: decisionNote, chosen_item_id: chosenItemId }
    return fromWrite(await this.client.from('proposals').update(changes).eq('id', id).select('id'))
  }

  async remove(id: string): Promise<Result<void>> {
    return fromWrite(await this.client.from('proposals').delete().eq('id', id).select('id'))
  }

  async options(): Promise<Result<ClientOption[]>> {
    const { data, error } = await this.client.rpc('client_options')
    const rows = fromQuery({ data: data as ClientOptionRow[] | null, error })
    return rows.ok ? ok(rows.value.map(toClientOption)) : rows
  }

  async clientSnapshot(id: string): Promise<Result<ClientSnapshot>> {
    const { data, error } = await this.client.rpc('proposal_client', { p_client: id })
    const json = fromQuery({ data: data as Record<string, unknown> | null, error })
    if (!json.ok) return json
    return json.value
      ? ok(clientFromJson(json.value))
      : err(appError('client-not-found', 'Cliente não encontrado.'))
  }

  async companySnapshot(): Promise<Result<CompanySnapshot>> {
    const { data, error } = await this.client.rpc('company_for_documents')
    const json = fromQuery({ data: data as Record<string, unknown> | null, error })
    return json.ok ? ok(companyFromJson(json.value ?? {})) : json
  }
}
