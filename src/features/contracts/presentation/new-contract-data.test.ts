import { describe, expect, it } from 'vitest'
import { missingCompanyData, resolveOrigin } from './new-contract-data'
import type { CompanySnapshot } from '@/shared/kernel/party-values'

const company: CompanySnapshot = {
  municipalRegistration: '',
  cnae: '',
  serviceCode: '',
  serviceDescription: '',
  legalName: 'Domínia Ltda',
  document: '11222333000181',
  street: 'Rua A',
  streetNumber: '1',
  complement: '',
  district: 'Centro',
  zip: '01000000',
  city: 'São Paulo',
  state: 'SP',
  phone: '',
  email: '',
  repName: 'Ana',
  repDocument: '52998224725',
  repRole: 'Sócia',
  pixKey: '',
  bank: '',
  beneficiary: '',
}

describe('missingCompanyData', () => {
  it('perfil completo: nada falta', () => {
    expect(missingCompanyData(company)).toEqual([])
  })

  it('lista o que falta, na ordem em que o contrato usa', () => {
    expect(missingCompanyData({ ...company, legalName: '', street: '', repDocument: '' })).toEqual([
      'razão social',
      'endereço',
      'representante legal',
    ])
  })
})

describe('resolveOrigin', () => {
  it('proposta: só vale com a proposta escolhida (o cliente é ignorado)', () => {
    expect(resolveOrigin('proposal', 'p1', 'c1')).toEqual({ kind: 'proposal', proposalId: 'p1' })
    expect(resolveOrigin('proposal', '', 'c1')).toBeNull()
  })

  it('avulso: só vale com o cliente escolhido (a proposta é ignorada)', () => {
    expect(resolveOrigin('client', 'p1', 'c1')).toEqual({ kind: 'client', clientId: 'c1' })
    expect(resolveOrigin('client', 'p1', '')).toBeNull()
  })
})
