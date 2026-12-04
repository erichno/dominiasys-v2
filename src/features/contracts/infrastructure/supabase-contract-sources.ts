import type { ContractSources } from '../application/ports'
import type { ClientOption } from '../domain/contract'
import type { ClientSnapshot, ProposalOption, ProposalSnapshot } from '../domain/source'
import {
  toClientOption,
  toClientSnapshot,
  toProposalOption,
  toProposalSnapshot,
  type ClientOptionRow,
  type ClientSnapshotJson,
  type ProposalOptionRow,
  type ProposalSourceJson,
} from './rows'
import { fromQuery } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

/** Lê clientes e propostas aprovadas por funções do banco que só devolvem o necessário para o contrato. */
export class SupabaseContractSources implements ContractSources {
  private readonly db: SupabaseClient

  constructor(db: SupabaseClient) {
    this.db = db
  }

  async clientOptions(): Promise<Result<ClientOption[]>> {
    const { data, error } = await this.db.rpc('client_options')
    const rows = fromQuery({ data: data as ClientOptionRow[] | null, error })
    return rows.ok ? ok(rows.value.map(toClientOption)) : rows
  }

  async pendingProposals(): Promise<Result<ProposalOption[]>> {
    const { data, error } = await this.db.rpc('contract_sources')
    const rows = fromQuery({ data: data as ProposalOptionRow[] | null, error })
    return rows.ok ? ok(rows.value.map(toProposalOption)) : rows
  }

  async proposal(id: string): Promise<Result<ProposalSnapshot>> {
    const { data, error } = await this.db.rpc('contract_source', { p_proposal: id })
    const json = fromQuery({ data: data as ProposalSourceJson | null, error })
    if (!json.ok) return json
    return json.value
      ? ok(toProposalSnapshot(json.value))
      : err(appError('proposal-not-found', 'Proposta aprovada não encontrada.'))
  }

  async client(id: string): Promise<Result<ClientSnapshot>> {
    const { data, error } = await this.db.rpc('contract_client', { p_client: id })
    const json = fromQuery({ data: data as ClientSnapshotJson | null, error })
    if (!json.ok) return json
    return json.value
      ? ok(toClientSnapshot(json.value))
      : err(appError('client-not-found', 'Cliente não encontrado.'))
  }
}
