import type { ContractRepository, NewContract, StatusChange } from '../application/ports'
import type { Contract, ContractDraft } from '../domain/contract'
import { CONTRACT_COLUMNS, toContract, toDraftRow, toNewRow, type ContractRow } from './rows'
import { fromQuery, fromWrite, readAll } from '@/shared/infrastructure/postgrest'
import type { SupabaseClient } from '@/shared/infrastructure/supabase-client'
import { appError, err, ok, type Result } from '@/shared/kernel/result'

const statusRow = (change: StatusChange) => {
  switch (change.status) {
    case 'assinado':
      return {
        status: 'assinado',
        signed_by: change.signedBy,
        signed_on: change.signedOn === '' ? null : change.signedOn,
      }
    case 'cancelado':
      return { status: 'cancelado', cancel_reason: change.cancelReason }
    default:
      return { status: change.status }
  }
}

export class SupabaseContractRepository implements ContractRepository {
  private readonly client: SupabaseClient

  constructor(client: SupabaseClient) {
    this.client = client
  }

  async list(): Promise<Result<Contract[]>> {
    const rows = await readAll<ContractRow>((from, to) =>
      this.client
        .from('contracts')
        .select(CONTRACT_COLUMNS)
        .order('number', { ascending: false })
        .range(from, to)
        .returns<ContractRow[]>(),
    )
    return rows.ok ? ok(rows.value.map(toContract)) : rows
  }

  async get(id: string): Promise<Result<Contract>> {
    const found = fromQuery(
      await this.client.from('contracts').select(CONTRACT_COLUMNS).eq('id', id).maybeSingle<ContractRow>(),
    )
    if (!found.ok) return found
    return found.value
      ? ok(toContract(found.value))
      : err(appError('contract-not-found', 'Contrato não encontrado.'))
  }

  async create(input: NewContract): Promise<Result<string>> {
    const created = fromQuery(
      await this.client.from('contracts').insert(toNewRow(input)).select('id').single<{ id: string }>(),
    )
    return created.ok ? ok(created.value.id) : created
  }

  async update(id: string, draft: ContractDraft): Promise<Result<void>> {
    return fromWrite(await this.client.from('contracts').update(toDraftRow(draft)).eq('id', id).select('id'))
  }

  async setStatus(id: string, change: StatusChange): Promise<Result<void>> {
    return fromWrite(await this.client.from('contracts').update(statusRow(change)).eq('id', id).select('id'))
  }
}
