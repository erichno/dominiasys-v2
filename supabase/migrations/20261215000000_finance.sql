-- Finanças (feature "financas"): caixa da empresa — lançamentos, contas e cartões, extratos com
-- conciliação (regras automáticas e IA), fundos e reservas, metas, custos (fixo/variável), balanço do ano.
--
-- Trazido do módulo Finanças do projeto de referência (milenacavichi), que acumulou 18 migrations; aqui
-- está o ESTADO FINAL delas numa só, com as mesmas regras:
--
--   fin_accounts             contas correntes e cartões (cartão: fecha/vence em dias fixos, cor)
--   fin_categories           segmentos (entradas) e tipos de custo (saídas), com marcas de análise:
--                            counts_revenue, settles_card (pagamento de fatura), is_aporte, is_extra e a
--                            natureza padrão do custo (fixo/variável/misto)
--   fin_entries              lançamentos; os de cartão são itens da fatura (só movem o caixa quando a fatura
--                            é paga). Crédito/estorno em cartão pode ser negativo.
--   fin_funds / _moves       fundos e reservas. Movimento: 'reservado' (separado, ainda na conta),
--                            'aplicado' (enviado/resgatado, move o caixa) ou 'programado' (resgate futuro);
--                            kind: movimento | abertura | rendimento | ajuste (só movimento mexe no caixa)
--   fin_settings             meta de faturamento, ponto de equilíbrio, limite MEI, preferência do gráfico
--   fin_opex_items           custo operacional mensal
--   fin_mix_items / _plan    serviços e quantidades planejadas por mês para atingir a meta
--   fin_statement_*          extratos importados (OFX/CSV/PDF/print) e suas linhas, conciliadas com lançamentos
--   fin_classify_feedback    se a sugestão (regra ou IA) foi aceita como veio
--   fin_classify_rules       regras de aprovação automática por contraparte e faixa de valor
--   fin_import_batches/_changes  lote de carga de histórico, com "desfazer lote"
--   fin_groups               grupos de análise do Balanço do ano (categorias + palavras)
--   fin_cost_accounts        natureza do custo por nome de gasto (vence a da categoria)
--
-- Acesso: ver = has_perm('financas', 1); escrever = has_perm('financas', 2) — RLS em todas as tabelas.
-- A IA (classificar extrato, analisar o ano, ler prints) passa pela Central de IA: três usos registrados
-- abaixo, com prompt editável na Central.

select public.register_feature('financas', 'Finanças',
  'Caixa da empresa: lançamentos, extratos, cartões, fundos, metas e balanço do ano', 90, 2, 0, false);

-- Contas, categorias e lançamentos ---------------------------------------------------------------

create table public.fin_accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  kind text not null check (kind in ('conta', 'cartao')),
  last4 text check (last4 is null or last4 ~ '^[0-9]{4}$'),
  -- Conta: saldo na data de abertura do controle (os lançamentos anteriores a ela não entram no saldo).
  opening_balance_cents bigint not null default 0,
  opening_date date,
  -- Cartão: dia em que a fatura fecha, dia em que vence e limite.
  closing_day smallint check (closing_day between 1 and 31),
  due_day smallint check (due_day between 1 and 31),
  limit_cents bigint check (limit_cents is null or limit_cents >= 0),
  -- Cor do cartão nas listas; sem cor o painel sugere uma pelo nome.
  color text check (color is null or color ~ '^#[0-9a-fA-F]{6}$'),
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (kind <> 'conta' or opening_date is not null),
  check (kind <> 'cartao' or (closing_day is not null and due_day is not null))
);

create table public.fin_categories (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('entrada', 'saida')),
  name text not null check (length(trim(name)) > 0),
  -- Só entradas: conta como receita (faturamento, meta, limite MEI). Aporte, reembolso e rendimento não.
  counts_revenue boolean not null default true,
  -- Saída que representa o pagamento da fatura do cartão: move o caixa, mas o custo são os itens da fatura.
  settles_card boolean not null default false check (not settles_card or kind = 'saida'),
  -- Entrada de aporte de capital (dinheiro de fora da empresa): destacada na Visão geral.
  is_aporte boolean not null default false check (not is_aporte or kind = 'entrada'),
  -- Entrada de venda extra (avulsa, depois do contrato): somada à parte nos contratos fechados.
  is_extra boolean not null default false check (not is_extra or kind = 'entrada'),
  -- Só saída: natureza padrão do custo; misto guarda a parte fixa em pontos-base (10000 = 100%).
  cost_nature text check (cost_nature in ('fixo', 'variavel', 'misto')),
  cost_fixed_bps integer check (cost_fixed_bps between 0 and 10000),
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  check (
    (cost_nature is null and cost_fixed_bps is null)
    or (kind = 'saida' and ((cost_nature = 'misto') = (cost_fixed_bps is not null)))
  )
);
create unique index fin_categories_name_idx on public.fin_categories (kind, lower(name));

create table public.fin_import_batches (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(trim(label)) > 0),
  source text not null default 'planilha',
  summary jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  reverted_at timestamptz
);

create table public.fin_entries (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('entrada', 'saida')),
  description text not null check (length(trim(description)) > 0),
  -- Negativo só em crédito/estorno de cartão (gatilho fin_entries_guard_amount).
  amount_cents bigint not null check (amount_cents <> 0),
  entry_date date not null,
  status text not null check (status in ('recebido', 'a_receber', 'pago', 'em_aberto', 'programado')),
  category_id uuid references public.fin_categories (id) on delete restrict,
  account_id uuid not null references public.fin_accounts (id) on delete restrict,
  payment_method text,
  installment_no smallint check (installment_no is null or installment_no >= 1),
  installments_total smallint check (installments_total is null or installments_total >= 1),
  invoice_issued boolean,
  -- Item de cartão pessoal (não é custo da empresa).
  personal boolean not null default false,
  notes text,
  -- Origem automática (ex.: recebimento de outro módulo) — evita importar duas vezes.
  source_kind text,
  source_ref text,
  -- Lote de importação que criou o lançamento; o texto que o banco escreveu.
  batch_id uuid references public.fin_import_batches (id) on delete set null,
  bank_description text,
  -- Como a entrada conta nos contratos fechados (null = automático).
  contract_role text check (contract_role is null or contract_role in ('novo', 'parcela', 'extra', 'outra')),
  -- Só saída: correção da natureza deste lançamento (vence a conta de custo e a categoria).
  cost_nature text check (cost_nature in ('fixo', 'variavel', 'misto')),
  cost_fixed_bps integer check (cost_fixed_bps between 0 and 10000),
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((kind = 'entrada' and status in ('recebido', 'a_receber')) or (kind = 'saida' and status in ('pago', 'em_aberto', 'programado'))),
  check ((source_kind is null) = (source_ref is null)),
  check (
    (cost_nature is null and cost_fixed_bps is null)
    or (kind = 'saida' and ((cost_nature = 'misto') = (cost_fixed_bps is not null)))
  )
);
create unique index fin_entries_source_idx on public.fin_entries (source_kind, source_ref) where source_kind is not null;
create index fin_entries_date_idx on public.fin_entries (entry_date);
create index fin_entries_account_idx on public.fin_entries (account_id, entry_date);
create index fin_entries_batch_idx on public.fin_entries (batch_id) where batch_id is not null;

-- Fundos e reservas ------------------------------------------------------------------------------

create table public.fin_funds (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  code text not null default '' check (length(code) <= 3),
  target_cents bigint not null default 0 check (target_cents >= 0),
  rule_text text not null default '',
  -- Regra de separação sobre uma entrada: percentual (centésimos de %, 1000 = 10%) e/ou valor fixo.
  percent_bps integer check (percent_bps is null or percent_bps between 1 and 10000),
  fixed_cents bigint check (fixed_cents is null or fixed_cents > 0),
  position integer not null default 0,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.fin_fund_moves (
  id uuid primary key default gen_random_uuid(),
  fund_id uuid not null references public.fin_funds (id) on delete cascade,
  move_date date not null,
  description text not null check (length(trim(description)) > 0),
  -- + aplicação (sai do caixa e vai pro fundo), − resgate (volta pro caixa).
  amount_cents bigint not null check (amount_cents <> 0),
  status text not null default 'aplicado' check (status in ('reservado', 'aplicado', 'programado')),
  -- Venda que originou a reserva.
  entry_id uuid references public.fin_entries (id) on delete set null,
  batch_id uuid references public.fin_import_batches (id) on delete set null,
  kind text not null default 'movimento' check (kind in ('movimento', 'abertura', 'rendimento', 'ajuste')),
  affects_cash boolean not null default true,
  -- Conta corrente de onde sai (ou para onde volta) o dinheiro.
  account_id uuid references public.fin_accounts (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  constraint fin_fund_moves_cash_kind check ((kind = 'movimento') = affects_cash),
  constraint fin_fund_moves_status_sign check (
    status = 'aplicado'
    or (status = 'reservado' and amount_cents > 0)
    or (status = 'programado' and amount_cents < 0 and kind = 'movimento')
  )
);
create index fin_fund_moves_idx on public.fin_fund_moves (fund_id, move_date desc);
create index fin_fund_moves_entry_idx on public.fin_fund_moves (entry_id) where entry_id is not null;
create index fin_fund_moves_reserved_idx on public.fin_fund_moves (fund_id) where status = 'reservado';
create index fin_fund_moves_batch_idx on public.fin_fund_moves (batch_id) where batch_id is not null;
create index fin_fund_moves_account_idx on public.fin_fund_moves (account_id) where account_id is not null;

-- Metas e planejamento ---------------------------------------------------------------------------

create table public.fin_settings (
  id boolean primary key default true check (id),
  revenue_goal_cents bigint not null default 0 check (revenue_goal_cents >= 0),
  break_even_cents bigint not null default 0 check (break_even_cents >= 0),
  mei_limit_cents bigint not null default 8100000 check (mei_limit_cents >= 0),
  show_projection boolean not null default true,
  updated_at timestamptz not null default now()
);
insert into public.fin_settings (id) values (true);

create table public.fin_opex_items (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(trim(label)) > 0),
  amount_cents bigint not null check (amount_cents >= 0),
  position integer not null default 0
);

create table public.fin_mix_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  unit_cents bigint not null check (unit_cents >= 0),
  position integer not null default 0,
  archived_at timestamptz
);

create table public.fin_mix_plan (
  month date not null check (extract(day from month) = 1),
  item_id uuid not null references public.fin_mix_items (id) on delete cascade,
  qty integer not null default 0 check (qty >= 0),
  primary key (month, item_id)
);

-- Extratos e conciliação -------------------------------------------------------------------------

create table public.fin_statement_imports (
  id uuid primary key default gen_random_uuid(),
  account_id uuid not null references public.fin_accounts (id) on delete cascade,
  filename text not null,
  period_start date,
  period_end date,
  line_count integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.fin_statement_lines (
  id uuid primary key default gen_random_uuid(),
  import_id uuid not null references public.fin_statement_imports (id) on delete cascade,
  account_id uuid not null references public.fin_accounts (id) on delete cascade,
  posted_on date not null,
  description text not null,
  -- Com sinal: entrada +, saída −.
  amount_cents bigint not null check (amount_cents <> 0),
  fingerprint text not null,
  status text not null default 'pendente' check (status in ('pendente', 'conciliado', 'ignorado')),
  entry_id uuid references public.fin_entries (id) on delete set null,
  created_at timestamptz not null default now(),
  check (status <> 'conciliado' or entry_id is not null)
);
create unique index fin_statement_lines_fp_idx on public.fin_statement_lines (account_id, fingerprint);
create index fin_statement_lines_entry_idx on public.fin_statement_lines (entry_id) where entry_id is not null;

create table public.fin_classify_feedback (
  id uuid primary key default gen_random_uuid(),
  line_id uuid references public.fin_statement_lines (id) on delete set null,
  source text not null check (source in ('regra', 'ia')),
  suggested_action text not null check (suggested_action in ('criar', 'ignorar', 'casar')),
  suggested_category_id uuid references public.fin_categories (id) on delete set null,
  final_action text not null check (final_action in ('criar', 'ignorar', 'casar')),
  final_category_id uuid references public.fin_categories (id) on delete set null,
  accepted boolean not null,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index fin_classify_feedback_created_idx on public.fin_classify_feedback (created_at desc);

create table public.fin_classify_rules (
  id uuid primary key default gen_random_uuid(),
  -- 'e' = entrada, 's' = saída. counterparty = nome normalizado (duas primeiras palavras relevantes).
  dir text not null check (dir in ('e', 's')),
  counterparty text not null check (length(counterparty) > 0),
  action text not null check (action in ('criar', 'ignorar')),
  category_id uuid references public.fin_categories (id) on delete cascade,
  title text not null default '',
  -- Faixa de valores (centavos, sem sinal) já vista nas decisões; fora dela a linha segue para revisão.
  min_cents bigint not null check (min_cents > 0),
  max_cents bigint not null check (max_cents >= min_cents),
  active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check (action = 'ignorar' or category_id is not null),
  unique (dir, counterparty)
);

-- O que um lote ALTEROU (guarda o "antes") e os cadastros que ele CRIOU (before = {"created": true}).
create table public.fin_import_changes (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.fin_import_batches (id) on delete cascade,
  table_name text not null check (table_name in ('fin_entries', 'fin_accounts', 'fin_categories', 'fin_funds')),
  row_id uuid not null,
  before jsonb not null
);
create index fin_import_changes_batch_idx on public.fin_import_changes (batch_id);

-- Análise ----------------------------------------------------------------------------------------

-- Grupo de análise do Balanço do ano: categorias (e, se quiser, palavras da descrição) sob um nome de
-- decisão ("Mão de obra", "Marketing"…). Os lançamentos não mudam: é só uma lente.
create table public.fin_groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 60),
  kind text not null check (kind in ('entrada', 'saida')),
  category_ids uuid[] not null default '{}',
  keywords text[] not null default '{}' check (array_length(keywords, 1) is null or array_length(keywords, 1) <= 30),
  position integer not null default 0,
  created_at timestamptz not null default now()
);

-- Natureza do custo por CONTA DE CUSTO (nome do gasto normalizado). Ordem de quem manda:
-- lançamento > conta de custo > categoria > sem classificação.
create table public.fin_cost_accounts (
  id uuid primary key default gen_random_uuid(),
  key text not null unique check (char_length(key) between 1 and 120),
  name text not null check (char_length(trim(name)) between 1 and 160),
  nature text not null check (nature in ('fixo', 'variavel', 'misto')),
  fixed_bps integer check (fixed_bps between 0 and 10000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((nature = 'misto') = (fixed_bps is not null))
);

-- Gatilhos ---------------------------------------------------------------------------------------

create trigger fin_accounts_touch before update on public.fin_accounts
  for each row execute function public.touch_updated_at();
create trigger fin_entries_touch before update on public.fin_entries
  for each row execute function public.touch_updated_at();
create trigger fin_settings_touch before update on public.fin_settings
  for each row execute function public.touch_updated_at();
create trigger fin_cost_accounts_touch before update on public.fin_cost_accounts
  for each row execute function public.touch_updated_at();

-- Apagar um lançamento conciliado devolve a linha do extrato para a fila; o que estava só reservado por
-- causa dele sai junto (o que já foi enviado à caixinha fica, sem vínculo, como histórico).
create or replace function public.fin_entry_before_delete()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  update public.fin_statement_lines set status = 'pendente', entry_id = null where entry_id = old.id;
  delete from public.fin_fund_moves where entry_id = old.id and status = 'reservado';
  return old;
end;
$$;
create trigger fin_entries_before_delete before delete on public.fin_entries
  for each row execute function public.fin_entry_before_delete();

-- Valor negativo só vale para estorno ou crédito em cartão.
create or replace function public.fin_entries_guard_amount()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.amount_cents < 0 and not (new.kind = 'saida' and exists (
    select 1 from public.fin_accounts a where a.id = new.account_id and a.kind = 'cartao'
  )) then
    raise exception 'Valor negativo só vale para estorno ou crédito em um cartão.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger fin_entries_guard_amount before insert or update of amount_cents, kind, account_id on public.fin_entries
  for each row execute function public.fin_entries_guard_amount();

-- A reserva acompanha a data do lançamento (o que já foi enviado à caixinha nunca muda de data por aqui).
create or replace function public.fin_entry_move_reserves()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.entry_date is distinct from old.entry_date then
    update public.fin_fund_moves set move_date = new.entry_date
    where entry_id = new.id and status = 'reservado' and move_date = old.entry_date;
  end if;
  return new;
end;
$$;
create trigger fin_entries_move_reserves after update of entry_date on public.fin_entries
  for each row execute function public.fin_entry_move_reserves();

-- Resgate nunca passa do que o fundo tem guardado.
create or replace function public.fin_fund_guard_redeem()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  have bigint;
begin
  if new.status = 'aplicado' and new.amount_cents < 0 then
    select coalesce(sum(amount_cents), 0) into have
    from public.fin_fund_moves
    where fund_id = new.fund_id and status = 'aplicado' and (tg_op = 'INSERT' or id <> new.id);
    if have + new.amount_cents < 0 then
      raise exception 'O fundo só tem R$ % guardado.', to_char(have / 100.0, 'FM999G999G990D00') using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger fin_fund_moves_guard before insert or update of amount_cents, status, fund_id on public.fin_fund_moves
  for each row execute function public.fin_fund_guard_redeem();

-- A conta de um movimento de fundo só pode ser conta corrente.
create or replace function public.fin_fund_moves_guard_account()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.account_id is not null and not exists (
    select 1 from public.fin_accounts a where a.id = new.account_id and a.kind = 'conta'
  ) then
    raise exception 'A conta de um movimento de fundo precisa ser uma conta corrente.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger fin_fund_moves_guard_account before insert or update of account_id on public.fin_fund_moves
  for each row execute function public.fin_fund_moves_guard_account();

revoke execute on function public.fin_entry_before_delete(), public.fin_entries_guard_amount(),
  public.fin_entry_move_reserves(), public.fin_fund_guard_redeem(), public.fin_fund_moves_guard_account()
  from public, anon, authenticated;

-- Funções chamadas pelo painel -------------------------------------------------------------------

-- Salva a separação de uma entrada de uma vez (troca só as linhas ainda 'reservado').
-- p_lines: [{ fund_id, amount_cents, description }]
create or replace function public.fin_save_split(p_entry uuid, p_date date, p_lines jsonb)
returns void language plpgsql set search_path = '' as $$
declare
  l jsonb;
  total bigint := 0;
  entry_cents bigint;
  sent bigint;
begin
  if not public.has_perm('financas', 2) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select amount_cents into entry_cents from public.fin_entries where id = p_entry and kind = 'entrada';
  if entry_cents is null then raise exception 'A separação só vale para uma entrada existente.' using errcode = '22023'; end if;
  select coalesce(sum(amount_cents), 0) into sent from public.fin_fund_moves where entry_id = p_entry and status = 'aplicado';
  for l in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    if coalesce((l ->> 'amount_cents')::bigint, 0) <= 0 then
      raise exception 'Cada linha precisa de um valor maior que zero.' using errcode = '22023';
    end if;
    total := total + (l ->> 'amount_cents')::bigint;
  end loop;
  if total + sent > entry_cents then
    raise exception 'O total separado (R$ %) passa do valor da entrada (R$ %).',
      to_char((total + sent) / 100.0, 'FM999G999G990D00'), to_char(entry_cents / 100.0, 'FM999G999G990D00')
      using errcode = '22023';
  end if;
  delete from public.fin_fund_moves where entry_id = p_entry and status = 'reservado';
  for l in select * from jsonb_array_elements(coalesce(p_lines, '[]'::jsonb)) loop
    insert into public.fin_fund_moves (fund_id, move_date, description, amount_cents, status, entry_id, created_by)
    values ((l ->> 'fund_id')::uuid, p_date, left(trim(l ->> 'description'), 200), (l ->> 'amount_cents')::bigint,
      'reservado', p_entry, auth.uid());
  end loop;
end;
$$;

-- Desfaz um lote: apaga o que ele criou, devolve o que alterou e marca o lote como desfeito. Recusa se
-- isso deixasse um fundo negativo (há resgate posterior que dependia do que o lote aplicou).
create or replace function public.fin_undo_batch(p_batch uuid)
returns jsonb language plpgsql set search_path = '' as $$
declare
  b public.fin_import_batches;
  n_entries int; n_moves int; n_restored int;
  neg record;
begin
  if not public.has_perm('financas', 2) then raise exception 'Sem permissão.' using errcode = '42501'; end if;
  select * into b from public.fin_import_batches where id = p_batch for update;
  if not found then raise exception 'Lote não encontrado.' using errcode = '22023'; end if;
  if b.reverted_at is not null then raise exception 'Este lote já foi desfeito.' using errcode = '22023'; end if;

  update public.fin_statement_lines set status = 'pendente', entry_id = null
  where entry_id in (select id from public.fin_entries where batch_id = p_batch);

  delete from public.fin_fund_moves where batch_id = p_batch;
  get diagnostics n_moves = row_count;

  select f.name, coalesce(sum(m.amount_cents), 0) as bal into neg
  from public.fin_funds f left join public.fin_fund_moves m on m.fund_id = f.id and m.status = 'aplicado'
  group by f.id, f.name having coalesce(sum(m.amount_cents), 0) < 0 limit 1;
  if found then
    raise exception 'Desfazer deixaria o fundo "%" negativo (há resgates posteriores). Ajuste esses resgates antes.', neg.name
      using errcode = '23514';
  end if;

  delete from public.fin_entries where batch_id = p_batch;
  get diagnostics n_entries = row_count;

  update public.fin_entries e set
    description = c.before ->> 'description',
    category_id = nullif(c.before ->> 'category_id', '')::uuid,
    notes = c.before ->> 'notes',
    bank_description = c.before ->> 'bank_description',
    payment_method = c.before ->> 'payment_method',
    invoice_issued = nullif(c.before ->> 'invoice_issued', '')::boolean,
    amount_cents = coalesce((c.before ->> 'amount_cents')::bigint, e.amount_cents),
    batch_id = null
  from public.fin_import_changes c
  where c.batch_id = p_batch and c.table_name = 'fin_entries' and c.row_id = e.id;
  get diagnostics n_restored = row_count;

  update public.fin_accounts a set
    opening_balance_cents = (c.before ->> 'opening_balance_cents')::bigint,
    opening_date = nullif(c.before ->> 'opening_date', '')::date
  from public.fin_import_changes c
  where c.batch_id = p_batch and c.table_name = 'fin_accounts' and c.row_id = a.id and c.before ? 'opening_balance_cents';

  delete from public.fin_funds f
  where f.id in (select row_id from public.fin_import_changes where batch_id = p_batch and table_name = 'fin_funds' and before ->> 'created' = 'true')
    and not exists (select 1 from public.fin_fund_moves m where m.fund_id = f.id);
  delete from public.fin_categories k
  where k.id in (select row_id from public.fin_import_changes where batch_id = p_batch and table_name = 'fin_categories' and before ->> 'created' = 'true')
    and not exists (select 1 from public.fin_entries e where e.category_id = k.id);
  delete from public.fin_accounts a
  where a.id in (select row_id from public.fin_import_changes where batch_id = p_batch and table_name = 'fin_accounts' and before ->> 'created' = 'true')
    and not exists (select 1 from public.fin_entries e where e.account_id = a.id)
    and not exists (select 1 from public.fin_statement_lines l where l.account_id = a.id);

  update public.fin_import_batches set reverted_at = now() where id = p_batch;
  return jsonb_build_object('entries_removed', n_entries, 'fund_moves_removed', n_moves, 'entries_restored', n_restored);
end;
$$;

revoke execute on function public.fin_save_split(uuid, date, jsonb), public.fin_undo_batch(uuid) from public, anon;
grant execute on function public.fin_save_split(uuid, date, jsonb), public.fin_undo_batch(uuid) to authenticated;

-- Limite de chamadas por janela (as Edge Functions de IA usam para conter gasto e abuso) ---------------

create table public.rate_hits (
  key text not null,
  hit_at timestamptz not null default now()
);
create index rate_hits_key_idx on public.rate_hits (key, hit_at desc);
alter table public.rate_hits enable row level security;
grant all on public.rate_hits to service_role;

-- Registra uma chamada e diz se ainda cabe no limite (máximo de p_max por p_seconds).
create or replace function public.rate_hit(p_key text, p_max integer, p_seconds integer)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  n integer;
begin
  delete from public.rate_hits where key = p_key and hit_at < now() - make_interval(secs => p_seconds);
  select count(*) into n from public.rate_hits where key = p_key;
  if n >= p_max then return false; end if;
  insert into public.rate_hits (key) values (p_key);
  return true;
end;
$$;
revoke execute on function public.rate_hit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.rate_hit(text, integer, integer) to service_role;

-- Acesso -----------------------------------------------------------------------------------------

do $$
declare t text;
begin
  foreach t in array array['fin_accounts', 'fin_categories', 'fin_entries', 'fin_funds', 'fin_fund_moves',
    'fin_settings', 'fin_opex_items', 'fin_mix_items', 'fin_mix_plan', 'fin_statement_imports',
    'fin_statement_lines', 'fin_classify_rules', 'fin_import_batches', 'fin_import_changes', 'fin_groups',
    'fin_cost_accounts']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
    execute format('grant all on public.%I to service_role', t);
    execute format($p$create policy "Finanças vê" on public.%I for select to authenticated using (public.has_perm('financas', 1))$p$, t);
    execute format($p$create policy "Finanças edita" on public.%I for all to authenticated using (public.has_perm('financas', 2)) with check (public.has_perm('financas', 2))$p$, t);
  end loop;
end $$;

-- Feedback: só se registra (nunca se edita nem apaga).
alter table public.fin_classify_feedback enable row level security;
grant select, insert on public.fin_classify_feedback to authenticated;
grant all on public.fin_classify_feedback to service_role;
create policy "Finanças vê" on public.fin_classify_feedback for select to authenticated
  using (public.has_perm('financas', 1));
create policy "Finanças registra" on public.fin_classify_feedback for insert to authenticated
  with check (public.has_perm('financas', 2));

-- IA (Central de IA) -----------------------------------------------------------------------------
-- O formato JSON da resposta vai no pedido (Edge Function), não no prompt: editar o prompt não quebra a leitura.

select public.register_ai_purpose('financas.classificar', 'Finanças · classificação do extrato',
  'Sugere categoria (ou ignorar) para linhas do extrato que o histórico não resolveu', 200,
  'Você ajuda a classificar movimentações do extrato bancário de uma pequena empresa de consultoria, '
  || 'software e treinamentos.' || chr(10)
  || 'Para cada linha, escolha: criar um lançamento com uma categoria, ou ignorar (transferência entre contas do '
  || 'próprio dono, aplicação/resgate, estorno que se anula).' || chr(10)
  || 'Entradas (valor positivo) só podem usar categorias do tipo "entrada" (segmentos de receita); saídas só do '
  || 'tipo "saida" (tipos de custo).' || chr(10)
  || 'Use os exemplos de decisões anteriores do usuário como principal referência; se não houver base razoável, '
  || 'devolva category_id null e confidence baixa — é melhor não chutar.' || chr(10)
  || 'title: nome curto e legível em português (ex.: "Ana Paula", "Mensalidade Adobe"), sem prefixos bancários, '
  || 'CPF ou números.' || chr(10)
  || 'reason: no máximo 12 palavras, dizendo por que (ex.: "Parece assinatura de software").' || chr(10)
  || 'confidence: 0 a 1.');

select public.register_ai_purpose('financas.analise', 'Finanças · análise do Balanço do ano',
  'Lê os números agregados do ano e aponta alertas, oportunidades e ações', 210,
  'Você é consultor financeiro de pequenas empresas de serviços (consultoria, software sob medida, '
  || 'treinamentos). Fala com quem administra a empresa, de forma direta e prática, em português do Brasil.' || chr(10)
  || 'Você recebe os números do ano (regime de caixa) já agregados: faturamento e custos por mês, linhas por '
  || 'categoria e por grupo de análise (ex.: Mão de obra, Pró-labore, Marketing) com o % do faturamento, vendas por '
  || 'segmento, maiores fornecedores e, quando houver, o ano anterior.' || chr(10)
  || 'Encontre o que importa para decidir: sazonalidade (meses fortes e fracos), concentração de receita em poucos '
  || 'segmentos, custo que cresce mais que o faturamento, peso de mão de obra, pró-labore e marketing sobre o '
  || 'faturamento, gastos recorrentes que podem ser cortados, retorno de marketing, caixa negativo e dependência de aporte.' || chr(10)
  || 'Seja específico: cite valores, percentuais e meses. Compare com referências saudáveis de pequenas empresas de '
  || 'serviços quando ajudar, deixando claro que é referência e não regra.' || chr(10)
  || 'Nunca invente números que não estão nos dados. Se faltar informação para concluir algo (ex.: não há grupo de '
  || 'marketing), diga o que cadastrar para a análise ficar melhor.' || chr(10)
  || 'Se vier uma pergunta, responda a ela primeiro (no summary e no primeiro insight).');

select public.register_ai_purpose('financas.leitura', 'Finanças · leitura de prints e PDFs',
  'Lê prints do app do banco (extrato ou fatura) e devolve cada lançamento. Precisa de um modelo que leia imagens', 220,
  'Você lê PRINTS de aplicativos de banco (extrato da conta ou fatura de cartão) de uma pequena empresa e devolve '
  || 'cada lançamento visível, com precisão de contador. Cada app tem um layout próprio: descubra o código visual da tela.' || chr(10)
  || 'REGRAS DE LEITURA' || chr(10)
  || '1. Devolva TODOS os lançamentos visíveis, na ordem em que aparecem (de cima para baixo). Não pule os pequenos '
  || '(ex.: rendimento de R$ 0,01). Não invente nada. Ignore saldo atual no topo, botões, filtros, banners e rodapé.' || chr(10)
  || '2. Datas: o cabeçalho de um dia ("Terça, 20 de outubro", "20 OUT", "20/10") vale para os lançamentos abaixo dele, '
  || 'até o próximo cabeçalho. Lançamentos acima do primeiro cabeçalho visível têm dia desconhecido: date null. Se o ano '
  || 'não aparece, use o ano que torne a data a mais recente que não passe de "hoje". Formato AAAA-MM-DD. Se o horário '
  || 'aparece (ex.: 14:30), devolva em time (HH:MM).' || chr(10)
  || '3. Nome: "type" é o tipo/método como aparece (ex.: "Pix enviado", "Pix recebido", "Débito", "Dinheiro resgatado", '
  || '"Pagamento de boleto"); "name" é a outra parte ou o estabelecimento como aparece; name null quando só há o tipo. '
  || 'Copie as letras do jeito que estão, sem corrigir.' || chr(10)
  || '4. Valor: "amount" é sempre POSITIVO, em reais com centavos (ex.: 1581.26). Nunca confunda o valor do lançamento '
  || 'com o saldo.' || chr(10)
  || '5. Sentido ("direction"): "entrada" se o dinheiro ENTROU na conta; "saida" se SAIU. Use todos os indícios juntos: '
  || 'o sinal (+ / − / -R$); as palavras (recebido, recebida, crédito, depósito, resgatado, resgate, estorno, reembolso, '
  || 'rendimento, remuneração = entrada; enviado, enviada, pagamento, compra, débito, boleto, tarifa, saque, aplicação, '
  || 'guardado, transferência enviada = saída); o ícone (seta saindo/para cima = saída; seta entrando/para baixo = entrada); '
  || 'a cor do ponto, do ícone ou do valor.' || chr(10)
  || '   A cor e o ícone têm o MESMO significado na tela inteira: ache primeiro os itens com sinal ou palavra clara para '
  || 'entender o código desta tela e aplique aos itens sem sinal. Em telas onde só a entrada leva "+" ou cor verde, o '
  || 'valor sem sinal e sem cor de entrada é saída (exceto resgates/estornos/créditos).' || chr(10)
  || '   "direction_sure": false quando você precisou adivinhar o sentido.' || chr(10)
  || '6. Fatura de cartão: compras = "saida"; pagamento da fatura recebido, estorno e crédito = "entrada". Parcelas '
  || '("3/10" ou "parcela 3 de 10") vão em installment_no e installments_total. Se aparecerem, devolva due_date '
  || '(vencimento, AAAA-MM-DD) e invoice_total (valor total da fatura).' || chr(10)
  || '7. Se a tela mostrar "Saldo do dia R$ X" (ou parecido) ao lado de um cabeçalho de dia, devolva em day_balances com '
  || 'a data e o saldo (número, pode ser negativo). Não invente saldos que não aparecem.' || chr(10)
  || '8. Se a imagem não for um extrato/fatura legível, devolva lines vazio e explique em "note".');
