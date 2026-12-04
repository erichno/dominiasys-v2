import { describe, expect, it } from 'vitest'
import { clientFromJson, clientValues, companyFromJson, companyValues, formatAddress } from './party-values'

describe('formatAddress', () => {
  it('monta o endereço completo', () => {
    expect(
      formatAddress({
        street: 'Rua das Flores',
        streetNumber: '249',
        complement: 'Sala 104',
        district: 'Centro',
        zip: '12242100',
        city: 'São José dos Campos',
        state: 'SP',
      }),
    ).toBe('Rua das Flores, nº 249, Sala 104, Centro, CEP 12242-100, São José dos Campos/SP')
  })

  it('sem logradouro fica vazio (vira campo a preencher)', () => {
    expect(
      formatAddress({
        street: '',
        streetNumber: '1',
        complement: '',
        district: '',
        zip: '',
        city: 'X',
        state: 'SP',
      }),
    ).toBe('')
  })

  it('pula o que não foi informado', () => {
    expect(
      formatAddress({
        street: 'Av. Brasil',
        streetNumber: '',
        complement: '',
        district: '',
        zip: '',
        city: '',
        state: '',
      }),
    ).toBe('Av. Brasil')
  })
})

describe('variáveis de cliente e empresa', () => {
  it('converte o cliente e o representante', () => {
    const client = clientFromJson({
      id: 'c1',
      name: 'Marketing Exemplo Ltda',
      kind: 'empresa',
      document: '11222333000181',
      street: 'Rua A',
      number: '10',
      city: 'Campinas',
      state: 'SP',
      rep_name: 'Maria Exemplo',
      rep_document: '52998224725',
      rep_role: 'Sócia',
      contact: { name: 'Ana', role: 'CTO', email: 'ana@exemplo.com', phone: '' },
    })
    expect(clientValues(client)).toMatchObject({
      cliente_documento: '11.222.333/0001-81',
      cliente_tipo_documento: 'CNPJ',
      cliente_endereco: 'Rua A, nº 10, Campinas/SP',
      cliente_cidade: 'Campinas/SP',
      cliente_representante_nome: 'Maria Exemplo',
      cliente_representante_cpf: '529.982.247-25',
      contato_nome: 'Ana',
    })
  })

  it('perfil vazio gera valores vazios, nunca "undefined"', () => {
    const values = companyValues(companyFromJson({}))
    expect(Object.values(values).every((value) => value === '')).toBe(true)
  })

  it('converte a empresa', () => {
    const values = companyValues(
      companyFromJson({
        legal_name: 'Domínia Teste Ltda',
        document: '11222333000181',
        pix_key: '11222333000181',
        city: 'Taubaté',
        state: 'SP',
      }),
    )
    expect(values).toMatchObject({
      empresa_razao_social: 'Domínia Teste Ltda',
      empresa_cnpj: '11.222.333/0001-81',
      empresa_pix: '11222333000181',
      empresa_cidade: 'Taubaté/SP',
    })
  })
})
