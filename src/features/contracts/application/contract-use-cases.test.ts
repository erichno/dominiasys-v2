import { describe, expect, it } from 'vitest'
import { DEVELOPMENT_CONTRACT, MAINTENANCE_CONTRACT } from '../domain/starter-template'
import {
  clientSnapshot,
  companySnapshot,
  contract,
  createFakeContracts,
  proposalSnapshot,
  template,
} from '../testing/fakes'

const request = {
  origin: { kind: 'proposal', proposalId: 'prop-1' } as const,
  templateId: 'tpl-1',
  title: '',
  startsOn: '2027-01-10',
  endsOn: '2027-12-31',
}

describe('contracts use cases', () => {
  it('gera o contrato da proposta: texto preenchido, valores e vínculos', async () => {
    const { services, contracts } = createFakeContracts()
    expect(await services.contracts.create(request)).toEqual({ ok: true, value: 'contract-new-1' })
    expect(contracts.created[0]).toMatchObject({
      clientId: 'client-1',
      proposalId: 'prop-1',
      templateId: 'tpl-1',
      title: 'Contrato — Acme Ltda',
      body: 'Contrato com Acme Ltda em 04/12/2026.',
      valueCents: 450000,
      monthlyCents: 90000,
      startsOn: '2027-01-10',
    })
  })

  it('gera contrato avulso, só com o cliente (campos da proposta ficam para preencher)', async () => {
    const { services, contracts } = createFakeContracts({
      templates: [template({ body: 'Valor {{proposta_valor_total}} para {{cliente_nome}}' })],
    })
    await services.contracts.create({
      ...request,
      origin: { kind: 'client', clientId: 'client-1' },
      title: 'Contrato avulso',
    })
    expect(contracts.created[0]).toMatchObject({
      proposalId: null,
      title: 'Contrato avulso',
      body: 'Valor [preencher: Valor total inicial] para Acme Ltda',
      valueCents: 0,
    })
  })

  it('o contrato de desenvolvimento sai completo com parâmetros, marcos e parcelas', async () => {
    const { services, contracts } = createFakeContracts({
      templates: [template({ body: DEVELOPMENT_CONTRACT.body })],
      company: companySnapshot(),
    })
    const result = await services.contracts.create({
      ...request,
      params: {
        param_modalidade: 'Cenário B',
        param_horas_estimadas: '120',
        param_prazo_execucao: '5 (cinco) meses',
        param_hora_adicional: '150,00',
        param_foro: 'Campinas',
      },
      milestones: [
        { name: 'Fundação', description: 'Base da plataforma', delivery: 'Ambiente publicado' },
        { name: 'Entrega final', description: 'Ajustes', delivery: 'Sistema em produção' },
      ],
      payment: { installments: 3, firstDueOn: '2027-02-10' },
    })
    expect(result.ok).toBe(true)
    const body = contracts.created[0]?.body ?? ''
    expect(body).toContain('Acme Ltda')
    expect(body).toContain('M1')
    expect(body).toContain('Fundação')
    expect(body).toContain('120 (cento e vinte)')
    expect(body).toContain('R$ 150,00')
    expect(body).toContain('10/02/2027')
    expect(body).toContain('4 de dezembro de 2026')
    expect(body).not.toMatch(/\{\{/)
    expect(body.match(/\[preencher: [^\]]+\]/g) ?? []).toEqual([])
  })

  it('o contrato de manutenção usa só os dados que tem e marca o que falta', async () => {
    const { services, contracts } = createFakeContracts({
      templates: [template({ body: MAINTENANCE_CONTRACT.body })],
    })
    await services.contracts.create(request)
    const body = contracts.created[0]?.body ?? ''
    expect(body).toContain('Acme Ltda')
    expect(body).toMatch(/\[preencher: [^\]]+\]/)
  })

  it('parcelas pedem um valor total; valor avulso negativo é recusado', async () => {
    const { services, contracts } = createFakeContracts({
      templates: [template({ body: 'Total {{proposta_valor_total}}' })],
    })
    const avulso = { ...request, origin: { kind: 'client', clientId: 'client-1' } as const }
    expect(
      await services.contracts.create({ ...avulso, payment: { installments: 2, firstDueOn: '2027-02-10' } }),
    ).toMatchObject({ error: { code: 'payment-no-value' } })
    expect(await services.contracts.create({ ...avulso, manualTotalCents: -1 })).toMatchObject({
      error: { code: 'value-invalid' },
    })
    expect(await services.contracts.create({ ...avulso, manualTotalCents: 100000 })).toMatchObject({
      ok: true,
    })
    expect(contracts.created[0]?.body).toBe('Total R$ 1.000,00')
  })

  it('não gera com modelo desativado, proposta ou modelo inexistentes', async () => {
    const off = createFakeContracts({ templates: [template({ active: false })] })
    expect(await off.services.contracts.create(request)).toMatchObject({
      error: { code: 'template-inactive' },
    })
    const ok = createFakeContracts()
    expect(await ok.services.contracts.create({ ...request, templateId: 'x' })).toMatchObject({ ok: false })
    expect(
      await ok.services.contracts.create({ ...request, origin: { kind: 'proposal', proposalId: 'x' } }),
    ).toMatchObject({ ok: false })
    expect(await ok.services.contracts.create({ ...request, endsOn: '2026-01-01' })).toMatchObject({
      error: { code: 'period-invalid' },
    })
    expect(ok.contracts.created).toEqual([])
  })

  it('enviar confere o texto salvo antes de mudar a situação', async () => {
    const { services, contracts } = createFakeContracts({
      contracts: [
        contract({ id: 'pendente', body: 'CNPJ [preencher: CNPJ/CPF do cliente]' }),
        contract({ id: 'ok' }),
      ],
    })
    expect(await services.contracts.send('pendente')).toMatchObject({ error: { code: 'pending-fields' } })
    expect(await services.contracts.send('ok')).toMatchObject({ ok: true })
    expect(contracts.calls).toEqual(['get:pendente', 'get:ok', 'setStatus:ok:enviado'])
  })

  it('assinar e cancelar exigem os dados e normalizam o texto', async () => {
    const { services, contracts } = createFakeContracts()
    expect(await services.contracts.sign('contract-1', { signedBy: '', signedOn: '' })).toMatchObject({
      ok: false,
    })
    await services.contracts.sign('contract-1', { signedBy: ' Ana Souza ', signedOn: '2026-12-10' })
    expect(await services.contracts.cancel('contract-1', ' ')).toMatchObject({ ok: false })
    await services.contracts.cancel('contract-1', ' Cliente desistiu ')
    expect(contracts.calls).toEqual([
      'setStatus:contract-1:assinado:Ana Souza:2026-12-10',
      'setStatus:contract-1:cancelado:Cliente desistiu',
    ])
  })

  it('devolve o erro do repositório sem esconder', async () => {
    const { services, contracts } = createFakeContracts({
      proposals: [proposalSnapshot({ client: clientSnapshot() })],
    })
    contracts.fail = true
    expect(await services.contracts.create(request)).toMatchObject({ error: { code: 'forbidden' } })
    expect(await services.contracts.reopen('contract-1')).toMatchObject({ ok: false })
  })
})
