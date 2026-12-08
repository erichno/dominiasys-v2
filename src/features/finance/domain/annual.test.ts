// Balanço do ano — regras puras, sem banco (testes vindos do projeto de referência).
import {
  annualLines,
  annualMatrix,
  salesBreakdown,
  salesByMonth,
  applyFilter,
  emptyFilter,
  inGroup,
  insightsPayload,
  selectionSummary,
  totals,
  type FinGroup,
} from './annual'
import type { FinData, FinEntry } from './finance'

const eq = (a: unknown, b: unknown, msg: string) => {
  if (JSON.stringify(a) !== JSON.stringify(b))
    throw new Error(`${msg}: ${JSON.stringify(a)} !== ${JSON.stringify(b)}`)
}
let n = 0
const e = (o: Partial<FinEntry>): FinEntry => ({
  id: `e${++n}`,
  kind: 'saida',
  description: 'x',
  amount_cents: 100_00,
  entry_date: '2026-03-10',
  status: 'pago',
  category_id: null,
  account_id: 'conta',
  payment_method: null,
  installment_no: null,
  installments_total: null,
  invoice_issued: null,
  personal: false,
  notes: null,
  source_kind: null,
  source_ref: null,
  ...o,
})
const cat = (id: string, kind: 'entrada' | 'saida', name: string, extra: Record<string, boolean> = {}) => ({
  id,
  kind,
  name,
  counts_revenue: true,
  settles_card: false,
  is_aporte: false,
  is_extra: false,
  counts_payroll: false,
  cost_nature: null,
  cost_fixed_bps: null,
  position: 0,
  archived_at: null,
  ...extra,
})

const data: FinData = {
  costAccounts: [],
  accounts: [
    {
      id: 'conta',
      name: 'Conta',
      kind: 'conta',
      last4: null,
      opening_balance_cents: 0,
      opening_date: '2025-01-01',
      closing_day: null,
      due_day: null,
      limit_cents: null,
      color: null,
      position: 0,
      archived_at: null,
    },
    {
      id: 'nubank',
      name: 'Nubank',
      kind: 'cartao',
      last4: null,
      opening_balance_cents: 0,
      opening_date: null,
      closing_day: 5,
      due_day: 12,
      limit_cents: null,
      color: null,
      position: 1,
      archived_at: null,
    },
  ],
  categories: [
    cat('casamento', 'entrada', 'Casamento'),
    cat('gestante', 'entrada', 'Gestante'),
    cat('aporte', 'entrada', 'Aporte extra', { counts_revenue: false, is_aporte: true }),
    cat('salario', 'saida', 'Salário'),
    cat('freela', 'saida', 'Freelancer'),
    cat('prolabore', 'saida', 'Prolabore'),
    cat('invest', 'saida', 'Investimento'),
    cat('cartoes', 'saida', 'Cartões', { settles_card: true }),
  ],
  entries: [
    // Casamento parcelado em 3 (1 venda) + casamento à vista + gestante
    e({
      kind: 'entrada',
      category_id: 'casamento',
      amount_cents: 1000_00,
      entry_date: '2026-01-15',
      status: 'recebido',
      installment_no: 1,
      installments_total: 3,
      description: 'Ana e Pedro',
    }),
    e({
      kind: 'entrada',
      category_id: 'casamento',
      amount_cents: 1000_00,
      entry_date: '2026-02-15',
      status: 'recebido',
      installment_no: 2,
      installments_total: 3,
      description: 'Ana e Pedro',
    }),
    e({
      kind: 'entrada',
      category_id: 'casamento',
      amount_cents: 1000_00,
      entry_date: '2026-12-15',
      status: 'a_receber',
      installment_no: 3,
      installments_total: 3,
      description: 'Ana e Pedro',
    }),
    e({
      kind: 'entrada',
      category_id: 'casamento',
      amount_cents: 4000_00,
      entry_date: '2026-06-01',
      status: 'recebido',
      description: 'Bia e Caio',
    }),
    e({
      kind: 'entrada',
      category_id: 'gestante',
      amount_cents: 800_00,
      entry_date: '2026-06-20',
      status: 'recebido',
    }),
    e({
      kind: 'entrada',
      category_id: 'aporte',
      amount_cents: 2000_00,
      entry_date: '2026-02-01',
      status: 'recebido',
    }),
    // Custos em conta
    e({ category_id: 'salario', amount_cents: 1500_00, entry_date: '2026-01-05' }),
    e({ category_id: 'freela', amount_cents: 300_00, entry_date: '2026-06-02' }),
    e({ category_id: 'prolabore', amount_cents: 2000_00, entry_date: '2026-06-05' }),
    e({
      category_id: 'invest',
      amount_cents: 500_00,
      entry_date: '2026-03-03',
      description: 'Tráfego pago Meta',
    }),
    e({ category_id: 'invest', amount_cents: 200_00, entry_date: '2026-03-04', description: 'Curso de IA' }),
    // Cartão: compras em fevereiro (fatura de março, vence 12/03), paga em 12/03 pela conta
    e({
      account_id: 'nubank',
      category_id: 'invest',
      amount_cents: 300_00,
      entry_date: '2026-02-10',
      description: 'FACEBK ADS',
    }),
    e({
      account_id: 'nubank',
      category_id: 'salario',
      amount_cents: 100_00,
      entry_date: '2026-02-11',
      description: 'Vale',
    }),
    e({
      category_id: 'cartoes',
      amount_cents: 400_00,
      entry_date: '2026-03-12',
      description: 'Pagamento fatura Nubank',
    }),
    // Ano anterior não entra
    e({ category_id: 'salario', amount_cents: 999_00, entry_date: '2025-12-30' }),
  ],
  funds: [],
  moves: [],
  settings: {
    revenue_goal_cents: 0,
    break_even_cents: 0,
    mei_limit_cents: 0,
    show_projection: false,
    tax_regime: 'simples',
    simples_annex: 'fator_r',
    activity_start: null,
    simples_rate_bps: null,
  },
  opex: [],
  mixItems: [],
  mixPlan: [],
  lines: [],
  imports: [],
  batches: [],
}
const groups: FinGroup[] = [
  {
    id: 'mo',
    name: 'Mão de obra',
    kind: 'saida',
    category_ids: ['salario', 'freela'],
    keywords: [],
    position: 1,
  },
  { id: 'pl', name: 'Pró-labore', kind: 'saida', category_ids: ['prolabore'], keywords: [], position: 2 },
  {
    id: 'mk',
    name: 'Marketing',
    kind: 'saida',
    category_ids: ['invest'],
    keywords: ['tráfego', 'ads'],
    position: 3,
  },
]

it('linhas do ano: tudo (inclui a receber) × só realizado; cartão entra repartido na data do pagamento', () => {
  const all = annualLines(data, 2026, { realized: false })
  const done = annualLines(data, 2026, { realized: true })
  eq(all.length - done.length, 1, 'só a parcela a receber some no realizado')
  const card = all.filter((l) => l.fromCard)
  eq(
    card.map((l) => [l.label, l.cents, l.date]),
    [
      ['Investimento', 300_00, '2026-03-12'],
      ['Salário', 100_00, '2026-03-12'],
    ],
    'itens do cartão no mês do pagamento',
  )
  if (all.some((l) => l.label === 'Cartões'))
    throw new Error('o pagamento da fatura não pode virar custo duplicado')
  if (all.some((l) => l.date.startsWith('2025'))) throw new Error('ano anterior entrou')
})

it('totais: faturamento sem aporte, custos com cartão repartido, resultado e margem', () => {
  const t = totals(annualLines(data, 2026, { realized: false }))
  eq(t.revenue, 7800_00, 'faturamento')
  eq(t.otherIncome, 2000_00, 'aporte fora do faturamento')
  eq(t.costs, 1500_00 + 300_00 + 2000_00 + 500_00 + 200_00 + 400_00, 'custos')
  eq(t.result, 7800_00 - 4900_00, 'resultado')
})

it('"quantos casamentos entraram no ano": venda parcelada conta uma vez', () => {
  const ls = applyFilter(
    annualLines(data, 2026, { realized: false }),
    { ...emptyFilter(), categoryIds: ['casamento'] },
    groups,
  )
  const s = selectionSummary(ls, 12)
  eq([s.total, s.count, s.sales, s.avgTicket], [7000_00, 4, 2, 3500_00], 'total, lançamentos, vendas, ticket')
  eq(s.byMonth[0]! + s.byMonth[1]! + s.byMonth[5]! + s.byMonth[11]!, 7000_00, 'mês a mês')
})

it('grupos: mão de obra soma categorias (inclusive do cartão); marketing usa palavras da descrição', () => {
  const ls = annualLines(data, 2026, { realized: false })
  eq(
    selectionSummary(applyFilter(ls, { ...emptyFilter(), groupIds: ['mo'] }, groups), 12).total,
    1500_00 + 300_00 + 100_00,
    'mão de obra',
  )
  eq(
    selectionSummary(applyFilter(ls, { ...emptyFilter(), groupIds: ['pl'] }, groups), 12).total,
    2000_00,
    'pró-labore',
  )
  const mk = applyFilter(ls, { ...emptyFilter(), groupIds: ['mk'] }, groups)
  eq(
    mk.map((l) => l.description),
    ['Tráfego pago Meta', 'FACEBK ADS'],
    'marketing: tráfego e ads, sem o curso',
  )
  if (
    inGroup(
      ls.find((l) => l.description === 'Curso de IA')!,
      groups[2]!,
    )
  )
    throw new Error('curso entrou no marketing')
})

it('filtros: texto sem acento, meses, conta e tipo', () => {
  const ls = annualLines(data, 2026, { realized: false })
  eq(applyFilter(ls, { ...emptyFilter(), text: 'trafego' }, groups).length, 1, 'texto sem acento')
  eq(
    applyFilter(ls, { ...emptyFilter(), fromMonth: 5, toMonth: 5, kind: 'entrada' }, groups).map(
      (l) => l.cents,
    ),
    [4000_00, 800_00],
    'só junho, só entradas',
  )
})

it('demonstrativo: grupos primeiro, cada custo em um só grupo, subtotais e resultado batem', () => {
  const ls = annualLines(data, 2026, { realized: false })
  const rows = annualMatrix(ls, groups)
  const get = (k: string) => rows.find((r) => r.key === k)!
  eq(get('revenue').total, 7800_00, 'faturamento')
  eq(get('g:mo').total, 1900_00, 'mão de obra')
  eq(get('g:mk').total, 800_00, 'marketing')
  eq(get('out:Investimento').total, 200_00, 'resto do investimento (o curso)')
  const items = rows.filter((r) => r.level === 'item' && r.kind === 'saida').reduce((a, r) => a + r.total, 0)
  eq(items, get('costs').total, 'itens somam o total de custos')
  eq(get('result').total, get('revenue').total - get('costs').total, 'resultado')
  eq(get('result').months[5], 4800_00 - 2300_00, 'resultado de junho')
  eq(Math.round(get('g:pl').share! * 1000), Math.round((2000 / 7800) * 1000), '% do faturamento')
})

it('IA: só agregados; descrições de entrada (clientes) não saem', () => {
  const ls = annualLines(data, 2026, { realized: false })
  const p = JSON.stringify(insightsPayload(2026, ls, null, groups, data.categories, 12))
  if (p.includes('Ana e Pedro') || p.includes('Bia e Caio')) throw new Error('nome de cliente foi para a IA')
  if (!p.includes('"faturamento":7800') || !p.includes('Mão de obra')) throw new Error('faltou agregado')
})

it('contratos fechados: à vista/1ª parcela por segmento; foto extra, parcelas antigas e aporte à parte; tudo soma as entradas', () => {
  const d: FinData = {
    ...data,
    categories: [
      ...data.categories,
      cat('sensual', 'entrada', 'Sensual'),
      cat('extra', 'entrada', 'Foto extra', { is_extra: true }),
    ],
    entries: [
      e({
        kind: 'entrada',
        category_id: 'sensual',
        amount_cents: 1000_00,
        entry_date: '2026-11-03',
        status: 'recebido',
      }),
      e({
        kind: 'entrada',
        category_id: 'sensual',
        amount_cents: 1000_00,
        entry_date: '2026-11-10',
        status: 'recebido',
      }),
      e({
        kind: 'entrada',
        category_id: 'sensual',
        amount_cents: 1000_00,
        entry_date: '2026-11-12',
        status: 'a_receber',
        installment_no: 1,
        installments_total: 2,
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 1000_00,
        entry_date: '2026-11-20',
        status: 'recebido',
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 700_00,
        entry_date: '2026-11-21',
        status: 'recebido',
        installment_no: 2,
        installments_total: 3,
      }),
      e({
        kind: 'entrada',
        category_id: 'extra',
        amount_cents: 150_00,
        entry_date: '2026-11-05',
        status: 'recebido',
      }),
      e({
        kind: 'entrada',
        category_id: 'extra',
        amount_cents: 250_00,
        entry_date: '2026-11-25',
        status: 'recebido',
      }),
      e({
        kind: 'entrada',
        category_id: 'aporte',
        amount_cents: 500_00,
        entry_date: '2026-11-02',
        status: 'recebido',
      }),
      e({ kind: 'saida', category_id: 'salario', amount_cents: 300_00, entry_date: '2026-11-05' }),
    ],
  }
  const nov = salesBreakdown(annualLines(d, 2026, { realized: false }).filter((l) => l.ym === '2026-11'))
  eq(nov.contracts.count, 4, '4 contratos fechados')
  eq(nov.contracts.cents, 4000_00, 'R$ 4.000 em contratos')
  eq(
    nov.contracts.bySegment,
    [
      { label: 'Sensual', count: 3, cents: 3000_00 },
      { label: 'Casamento', count: 1, cents: 1000_00 },
    ],
    '3 sensual e 1 casamento',
  )
  eq(nov.contracts.pendingCents, 1000_00, 'uma 1ª parcela ainda a receber')
  eq(nov.extras, { count: 2, cents: 400_00, pendingCents: 0 }, 'R$ 400 em fotos extras, fora dos contratos')
  eq(nov.installments, { count: 1, cents: 700_00 }, '2ª parcela é de contrato antigo')
  eq(nov.other, { count: 1, cents: 500_00 }, 'aporte fora da receita')
  eq(
    nov.contracts.cents + nov.installments.cents + nov.extras.cents + nov.other.cents,
    nov.total,
    'as partes somam as entradas',
  )
  eq(nov.total, 5600_00, 'total de entradas')
  eq(
    salesByMonth(annualLines(d, 2026, { realized: true }))[10]!.contracts.count,
    3,
    'realizado: só o que já entrou',
  )
  eq(
    annualLines(d, 2026, { realized: false, onlyIncome: true }).every((l) => l.kind === 'entrada'),
    true,
    'onlyIncome não traz custos',
  )
})

it('contrato novo × parcela: parcelado de cliente que já tinha lançamento, devolução em Outros e correção manual', () => {
  const d: FinData = {
    ...data,
    categories: [...data.categories, cat('outros', 'entrada', 'Outros')],
    entries: [
      // Josi e André: 1/6 em junho (campo de parcela), depois a planilha deixou o campo vazio
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 420_00,
        entry_date: '2026-06-30',
        status: 'recebido',
        installment_no: 1,
        installments_total: 6,
        payment_method: 'PIX parcelado',
        description: 'Josi e Andre - Casamento',
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 420_00,
        entry_date: '2026-08-31',
        status: 'recebido',
        payment_method: 'PIX parcelado',
        description: 'Josi e Andre - Casamento',
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 420_00,
        entry_date: '2026-11-11',
        status: 'recebido',
        payment_method: 'PIX parcelado',
        description: 'Josi e Andre - Casamento',
      }),
      // Parcelado, mas primeiro lançamento do cliente: contrato novo
      e({
        kind: 'entrada',
        category_id: 'gestante',
        amount_cents: 300_00,
        entry_date: '2026-11-12',
        status: 'recebido',
        payment_method: 'PIX parcelado',
        description: 'Marina - Gestante',
      }),
      // À vista de um cliente que volta: contrato novo (não é parcelado)
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 900_00,
        entry_date: '2026-11-15',
        status: 'recebido',
        payment_method: 'PIX à vista',
        description: 'Josi e Andre - Casamento',
      }),
      // Devolução em Outros: não é contrato
      e({
        kind: 'entrada',
        category_id: 'outros',
        amount_cents: 29_40,
        entry_date: '2026-11-24',
        status: 'recebido',
        description: 'Devolucao pagamento errado escola',
      }),
      // Correção manual vence o automático (nos dois sentidos)
      e({
        kind: 'entrada',
        category_id: 'gestante',
        amount_cents: 200_00,
        entry_date: '2026-11-20',
        status: 'recebido',
        description: 'Avulso A',
        contract_role: 'outra',
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 420_00,
        entry_date: '2026-11-25',
        status: 'recebido',
        payment_method: 'PIX parcelado',
        description: 'Josi e Andre - Casamento',
        contract_role: 'novo',
      }),
    ],
  }
  const lines = annualLines(d, 2026, { realized: false })
  const nov = lines.filter((l) => l.ym === '2026-11')
  const role = (desc: string, day: string) =>
    nov.find((l) => l.description === desc && l.date.endsWith(day))?.role
  eq(role('Josi e Andre - Casamento', '-11'), 'parcela', 'parcelado do Josi com o campo vazio é parcela')
  eq(role('Marina - Gestante', '-12'), 'novo', 'parcelado sem lançamento anterior é contrato novo')
  eq(role('Josi e Andre - Casamento', '-15'), 'novo', 'à vista é contrato novo')
  eq(role('Devolucao pagamento errado escola', '-24'), 'outra', 'devolução em Outros não é contrato')
  eq(role('Avulso A', '-20'), 'outra', 'correção manual: outra entrada')
  eq(role('Josi e Andre - Casamento', '-25'), 'novo', 'correção manual: contrato novo')
  const b = salesBreakdown(nov)
  eq(b.contracts.count, 3, 'Marina + Josi à vista + Josi marcado')
  eq(b.installments, { count: 1, cents: 420_00 }, 'uma parcela')
  eq(b.other.count, 2, 'devolução e avulso')
  eq(b.contracts.cents + b.installments.cents + b.extras.cents + b.other.cents, b.total, 'soma = entradas')
  eq(lines.find((l) => l.date === '2026-06-30')?.role, 'novo', '1/6 em junho é o contrato novo de junho')
})

it('foto extra nunca é contrato novo, nem quando a carga a deixou num segmento (texto) ou quando você marca', () => {
  const d: FinData = {
    ...data,
    entries: [
      e({
        kind: 'entrada',
        category_id: 'gestante',
        amount_cents: 481_21,
        entry_date: '2026-03-20',
        status: 'recebido',
        description: 'Lilian Foto Extra',
        notes: 'Serviço: Foto Extra · Fotos: 8 · Contrato: R$ 481,21',
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 750_00,
        entry_date: '2026-03-21',
        status: 'recebido',
        description: 'Erika - fotos extras Todas',
        notes: null,
      }),
      e({
        kind: 'entrada',
        category_id: 'casamento',
        amount_cents: 100_00,
        entry_date: '2026-03-22',
        status: 'recebido',
        description: 'Vídeo extra do casal',
      }),
      e({
        kind: 'entrada',
        category_id: 'gestante',
        amount_cents: 90_00,
        entry_date: '2026-03-23',
        status: 'recebido',
        description: 'Camilla',
        contract_role: 'extra',
      }),
      e({
        kind: 'entrada',
        category_id: 'gestante',
        amount_cents: 800_00,
        entry_date: '2026-03-24',
        status: 'recebido',
        description: 'Marina',
        notes: 'Serviço: Estudio',
      }),
      e({
        kind: 'entrada',
        category_id: 'aporte',
        amount_cents: 1000_00,
        entry_date: '2026-03-25',
        status: 'recebido',
        description: 'Aporte extra',
        notes: 'Serviço: Aporte Extra',
      }),
    ],
  }
  const b = salesBreakdown(annualLines(d, 2026, { realized: false }))
  eq(b.contracts.count, 1, 'só a Marina é contrato novo')
  eq(
    b.extras,
    { count: 4, cents: 481_21 + 750_00 + 100_00 + 90_00, pendingCents: 0 },
    'quatro fotos/vídeos extras, em qualquer categoria',
  )
  eq(b.other.cents, 1000_00, 'aporte extra não é foto extra')
})
