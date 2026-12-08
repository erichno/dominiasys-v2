// Natureza do custo e custo fixo — regras puras, sem banco (testes vindos do projeto de referência).
import {
  breakEven,
  classifiedShare,
  costKey,
  displayName,
  costRows,
  costSplit,
  fixedForecast,
  resolveNature,
  lookupFor,
  type CostAccount,
} from './costs'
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
const cat = (id: string, kind: 'entrada' | 'saida', name: string, extra: Record<string, unknown> = {}) => ({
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
const base = (
  entries: FinEntry[],
  costAccounts: CostAccount[] = [],
  categories = [
    cat('venda', 'entrada', 'Ensaios'),
    cat('contas', 'saida', 'Contas fixas'),
    cat('invest', 'saida', 'Investimento'),
  ],
): FinData => ({
  costAccounts,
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
  ],
  categories: categories as FinData['categories'],
  entries,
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
})
const acc = (key: string, nature: CostAccount['nature'], fixed_bps: number | null = null): CostAccount => ({
  id: key,
  key,
  name: key.charAt(0).toUpperCase() + key.slice(1),
  nature,
  fixed_bps,
})

it('costKey: o mesmo gasto cai na mesma conta, com datas, parcelas e meses ignorados', () => {
  eq(costKey('Adobe 14/08'), 'adobe', 'data')
  eq(costKey('ADOBE (2/12)'), 'adobe', 'parcela')
  eq(costKey('Adobé ago/26'), 'adobe', 'mês e acento')
  eq(costKey('Aluguel - Sala 3  Novembro 2026'), 'aluguel sala', 'mês por extenso e número')
  eq(costKey('Pagamento de Fatura Porto 10/2026'), 'pagamento fatura porto', 'stopwords')
  eq(costKey('1234'), 'sem nome', 'só números')
  eq(
    costKey('Contador Fulano de Tal Ltda Mensalidade extra'),
    'contador fulano tal mensalidade',
    'no máximo 4 palavras',
  )
})

it('displayName: tira data, parcela, mês e número, mantendo acento e maiúsculas', () => {
  eq(displayName('Aluguel 05/10'), 'Aluguel', 'data')
  eq(displayName('Adobé Creative (2/12)'), 'Adobé Creative', 'parcela')
  eq(displayName('Internet - Março 2026'), 'Internet', 'mês por extenso')
  eq(displayName('Energia ago/26'), 'Energia', 'mês abreviado')
  eq(displayName('2026'), '2026', 'só número: mantém')
})

it('resolveNature: lançamento > conta de custo > categoria > sem classificação', () => {
  const data = base(
    [],
    [acc('aluguel', 'fixo')],
    [
      cat('contas', 'saida', 'Contas fixas', { cost_nature: 'variavel' }),
      cat('invest', 'saida', 'Investimento'),
    ],
  )
  const lk = lookupFor(data)
  eq(
    resolveNature({ description: 'Aluguel 03/10', category_id: 'contas' }, lk),
    { nature: 'fixo', fixedShare: 1, source: 'conta' },
    'conta vence a categoria',
  )
  eq(
    resolveNature({ description: 'Luz', category_id: 'contas' }, lk),
    { nature: 'variavel', fixedShare: 0, source: 'categoria' },
    'categoria',
  )
  eq(
    resolveNature(
      { description: 'Aluguel', category_id: 'contas', cost_nature: 'misto', cost_fixed_bps: 3000 },
      lk,
    ),
    { nature: 'misto', fixedShare: 0.3, source: 'lancamento' },
    'lançamento vence tudo',
  )
  eq(
    resolveNature({ description: 'Coisa', category_id: 'invest' }, lk),
    { nature: null, fixedShare: 0, source: null },
    'sem classificação',
  )
})

it('costSplit: misto reparte pelo % fixo; sem classificação fica à parte; compra pessoal não entra', () => {
  const data = base(
    [
      e({ description: 'Aluguel', amount_cents: 2000_00, entry_date: '2026-03-05' }),
      e({ description: 'Energia', amount_cents: 300_00, entry_date: '2026-03-06' }),
      e({ description: 'Tráfego pago', amount_cents: 500_00, entry_date: '2026-03-07' }),
      e({ description: 'Coisa solta', amount_cents: 70_00, entry_date: '2026-03-08' }),
      e({ description: 'Mercado pessoal', amount_cents: 999_00, entry_date: '2026-03-09', personal: true }),
      e({ description: 'Aluguel', amount_cents: 2000_00, entry_date: '2026-04-05' }),
    ],
    [acc('aluguel', 'fixo'), acc('energia', 'misto', 6000), acc('trafego pago', 'variavel')],
  )
  eq(
    costSplit(data, '2026-03'),
    { fixed: 2000_00 + 180_00, variable: 120_00 + 500_00, unclassified: 70_00, total: 2870_00 },
    'março',
  )
})

it('fixedForecast: recorrentes (2 de 3 meses fechados) entram no previsto se ainda não lançadas; mês passado é só o realizado', () => {
  const entries = [
    // últimos meses fechados (hoje = 2026-06): mar, abr, mai
    e({ description: 'Aluguel', amount_cents: 2000_00, entry_date: '2026-03-05' }),
    e({ description: 'Aluguel', amount_cents: 2000_00, entry_date: '2026-04-05' }),
    e({ description: 'Aluguel', amount_cents: 2200_00, entry_date: '2026-05-05' }),
    e({ description: 'Contador', amount_cents: 400_00, entry_date: '2026-04-10' }), // só 1 mês: não é recorrente
    e({ description: 'Internet', amount_cents: 150_00, entry_date: '2026-04-12' }),
    e({ description: 'Internet', amount_cents: 150_00, entry_date: '2026-05-12' }),
    e({ description: 'Tráfego', amount_cents: 900_00, entry_date: '2026-05-20' }), // variável: não entra no fixo
    // mês corrente: a internet já foi lançada (a pagar)
    e({ description: 'Internet', amount_cents: 150_00, entry_date: '2026-06-12', status: 'em_aberto' }),
  ]
  const data = base(entries, [
    acc('aluguel', 'fixo'),
    acc('contador', 'fixo'),
    acc('internet', 'fixo'),
    acc('trafego', 'variavel'),
  ])
  const june = fixedForecast(data, '2026-06', '2026-06')
  eq(june.launched, 150_00, 'lançado em junho')
  eq(
    june.items,
    [{ key: 'aluguel', name: 'Aluguel', cents: 2066_67 }],
    'só o aluguel falta (média 2066,67); contador só apareceu 1 vez',
  )
  eq(june.estimated, 2066_67, 'estimado')
  const july = fixedForecast(data, '2026-07', '2026-06')
  eq(july.launched, 0, 'julho sem lançamento')
  eq(
    july.items.map((i) => i.key),
    ['aluguel', 'internet'],
    'julho: aluguel e internet se repetem',
  )
  eq(fixedForecast(data, '2026-05', '2026-06').estimated, 0, 'mês passado: só o realizado')
  eq(fixedForecast(data, '2026-05', '2026-06').launched, 2200_00 + 150_00, 'realizado de maio')
})

it('breakEven: custo fixo ÷ margem dos últimos 3 meses fechados', () => {
  const entries: FinEntry[] = []
  for (const m of ['03', '04', '05']) {
    entries.push(
      e({
        kind: 'entrada',
        category_id: 'venda',
        amount_cents: 10000_00,
        entry_date: `2026-${m}-10`,
        status: 'recebido',
        description: 'Ensaio',
      }),
    )
    entries.push(e({ description: 'Tráfego', amount_cents: 2000_00, entry_date: `2026-${m}-11` }))
    entries.push(e({ description: 'Aluguel', amount_cents: 3000_00, entry_date: `2026-${m}-05` }))
  }
  const data = base(entries, [acc('aluguel', 'fixo'), acc('trafego', 'variavel')])
  const be = breakEven(data, '2026-06', '2026-06')
  if (!be.ok) throw new Error('deveria calcular: ' + be.reason)
  eq(be.margin, 0.8, 'margem = (10000-2000)/10000')
  eq(be.fixed, 3000_00, 'previsto: aluguel recorrente ainda não lançado em junho')
  eq(be.needed, 3750_00, '3000 / 0,8')
  eq(be.windowMonths, ['2026-03', '2026-04', '2026-05'], 'janela')
  const none = breakEven(base([], []), '2026-06', '2026-06')
  eq(none.ok, false, 'sem faturamento não calcula')
})

it('costRows e classifiedShare: maiores primeiro, natureza da conta ou da categoria, e o quanto falta classificar', () => {
  const data = base(
    [
      e({
        description: 'Aluguel 03/10',
        amount_cents: 2000_00,
        entry_date: '2026-03-05',
        category_id: 'contas',
      }),
      e({
        description: 'Aluguel 04/10',
        amount_cents: 2000_00,
        entry_date: '2026-04-05',
        category_id: 'contas',
      }),
      e({ description: 'Meta Ads', amount_cents: 500_00, entry_date: '2026-03-07', category_id: 'invest' }),
      e({ description: 'Café', amount_cents: 20_00, entry_date: '2026-03-08', category_id: 'contas' }),
    ],
    [acc('aluguel', 'fixo')],
    [
      cat('contas', 'saida', 'Contas fixas', { cost_nature: 'variavel' }),
      cat('invest', 'saida', 'Investimento'),
    ],
  )
  const rows = costRows(data, '2026-04')
  eq(
    rows.map((r) => [r.key, r.name, r.count, r.total, r.nature, r.source]),
    [
      ['aluguel', 'Aluguel', 2, 4000_00, 'fixo', 'conta'],
      ['meta ads', 'Meta Ads', 1, 500_00, null, null],
      ['cafe', 'Café', 1, 20_00, 'variavel', 'categoria'],
    ],
    'linhas',
  )
  const s = classifiedShare(rows)
  eq([s.accounts, s.classified, s.unclassifiedTotal], [3, 2, 500_00], 'cobertura')
})
