-- Testes de Finanças no banco (pgTAP): npm run db:test
begin;
select plan(26);

set local session_replication_role = replica;
-- Independe de dados existentes (inclusive de Finanças): limpa dentro da transação (revertida no rollback).
delete from public.fin_classify_feedback; delete from public.fin_statement_lines; delete from public.fin_statement_imports;
delete from public.fin_fund_moves; delete from public.fin_entries; delete from public.fin_import_changes;
delete from public.fin_import_batches; delete from public.fin_funds; delete from public.fin_classify_rules;
delete from public.fin_groups; delete from public.fin_cost_accounts; delete from public.fin_mix_plan;
delete from public.fin_mix_items; delete from public.fin_opex_items; delete from public.fin_categories;
delete from public.fin_accounts; delete from public.rate_hits;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: admin (edita Finanças pelo padrão do papel), staff sem acesso, staff que só vê.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin@fin.local', '{"name":"Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f2', 'staff@fin.local', '{"name":"Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f3', 'leitor@fin.local', '{"name":"Leitor"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set permissions = '{"financas":"view"}' where id = '00000000-0000-0000-0000-0000000000f3';

-- Dados (como dono, sem RLS).
insert into public.fin_accounts (id, name, kind, opening_balance_cents, opening_date) values
  ('f0000000-0000-0000-0000-000000000001', 'Conta PJ', 'conta', 100000, '2026-01-01'),
  ('f0000000-0000-0000-0000-000000000002', 'Conta 2', 'conta', 0, '2026-01-01');
insert into public.fin_accounts (id, name, kind, closing_day, due_day) values
  ('f0000000-0000-0000-0000-000000000003', 'Cartão', 'cartao', 25, 5);
insert into public.fin_categories (id, kind, name) values
  ('f1000000-0000-0000-0000-000000000001', 'entrada', 'Consulting'),
  ('f1000000-0000-0000-0000-000000000002', 'saida', 'Softwares');
insert into public.fin_entries (id, kind, description, amount_cents, entry_date, status, category_id, account_id) values
  ('f2000000-0000-0000-0000-000000000001', 'entrada', 'Projeto X', 100000, '2026-03-10', 'recebido',
    'f1000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001');
insert into public.fin_funds (id, name, percent_bps) values
  ('f3000000-0000-0000-0000-000000000001', 'Reserva', 1000);

-- Travas de dados --------------------------------------------------------------------------------
select throws_ok($$insert into public.fin_entries (kind, description, amount_cents, entry_date, status, account_id)
  values ('saida', 'x', -500, '2026-03-01', 'pago', 'f0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'valor negativo em conta corrente é recusado');
select lives_ok($$insert into public.fin_entries (kind, description, amount_cents, entry_date, status, account_id)
  values ('saida', 'Estorno', -500, '2026-03-01', 'pago', 'f0000000-0000-0000-0000-000000000003')$$,
  'estorno negativo em cartão é aceito');
select throws_ok($$insert into public.fin_entries (kind, description, amount_cents, entry_date, status, account_id)
  values ('entrada', 'x', 100, '2026-03-01', 'pago', 'f0000000-0000-0000-0000-000000000001')$$,
  '23514', null, 'entrada não pode ficar "pago"');
select throws_ok($$insert into public.fin_fund_moves (fund_id, move_date, description, amount_cents, account_id)
  values ('f3000000-0000-0000-0000-000000000001', '2026-03-01', 'x', 100, 'f0000000-0000-0000-0000-000000000003')$$,
  '23514', null, 'movimento de fundo não sai de cartão');
select throws_ok($$insert into public.fin_fund_moves (fund_id, move_date, description, amount_cents)
  values ('f3000000-0000-0000-0000-000000000001', '2026-03-01', 'Resgate', -100)$$,
  '23514', null, 'resgate maior que o saldo do fundo é recusado');
select throws_ok($$insert into public.fin_fund_moves (fund_id, move_date, description, amount_cents, status)
  values ('f3000000-0000-0000-0000-000000000001', '2026-03-01', 'x', 100, 'programado')$$,
  '23514', null, 'resgate programado precisa ser negativo');

-- RLS: quem não tem acesso não vê nada; quem só vê não escreve ---------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select is((select count(*)::int from public.fin_entries), 0, 'sem acesso a Finanças, não vê lançamentos');
select is((select count(*)::int from public.fin_accounts), 0, 'sem acesso a Finanças, não vê contas');
select throws_ok($$select public.fin_save_split('f2000000-0000-0000-0000-000000000001', '2026-03-10', '[]')$$,
  '42501', null, 'sem acesso, não separa fundos');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated"}', true);
select is((select count(*)::int from public.fin_accounts), 3, 'quem vê lista as contas');
select is((select count(*)::int from public.fin_settings), 1, 'quem vê lê as metas');
select throws_ok($$insert into public.fin_categories (kind, name) values ('saida', 'Teste')$$,
  '42501', null, 'quem só vê não cria categoria');
update public.fin_entries set description = 'mudou';
select is((select count(*)::int from public.fin_entries where description = 'mudou'), 0,
  'quem só vê não altera lançamentos');
select throws_ok($$select public.rate_hit('x', 1, 60)$$, '42501', null, 'limite de chamadas é só do servidor');

-- Quem edita ------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select lives_ok($$select public.fin_save_split('f2000000-0000-0000-0000-000000000001', '2026-03-10',
  '[{"fund_id":"f3000000-0000-0000-0000-000000000001","amount_cents":10000,"description":"10% Reserva"}]')$$,
  'separa a entrada entre fundos');
select is((select status from public.fin_fund_moves where entry_id = 'f2000000-0000-0000-0000-000000000001'), 'reservado',
  'a separação fica reservada (ainda na conta)');
select throws_ok($$select public.fin_save_split('f2000000-0000-0000-0000-000000000001', '2026-03-10',
  '[{"fund_id":"f3000000-0000-0000-0000-000000000001","amount_cents":200000,"description":"x"}]')$$,
  '22023', null, 'separação maior que a entrada é recusada');

update public.fin_entries set entry_date = '2026-04-02' where id = 'f2000000-0000-0000-0000-000000000001';
select is((select move_date from public.fin_fund_moves where entry_id = 'f2000000-0000-0000-0000-000000000001'),
  '2026-04-02'::date, 'a reserva acompanha a nova data da entrada');

-- Enviar à caixinha e resgatar.
update public.fin_fund_moves set status = 'aplicado', account_id = 'f0000000-0000-0000-0000-000000000001'
  where entry_id = 'f2000000-0000-0000-0000-000000000001';
select lives_ok($$insert into public.fin_fund_moves (fund_id, move_date, description, amount_cents)
  values ('f3000000-0000-0000-0000-000000000001', '2026-04-10', 'Resgate', -4000)$$,
  'resgate dentro do saldo é aceito');

-- Extrato conciliado: apagar o lançamento devolve a linha para a fila.
insert into public.fin_statement_imports (id, account_id, filename) values
  ('f4000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', 'extrato.ofx');
insert into public.fin_entries (id, kind, description, amount_cents, entry_date, status, category_id, account_id) values
  ('f2000000-0000-0000-0000-000000000002', 'saida', 'Adobe', 9900, '2026-03-12', 'pago',
    'f1000000-0000-0000-0000-000000000002', 'f0000000-0000-0000-0000-000000000001');
insert into public.fin_statement_lines (id, import_id, account_id, posted_on, description, amount_cents, fingerprint, status, entry_id)
  values ('f5000000-0000-0000-0000-000000000001', 'f4000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001',
    '2026-03-12', 'ADOBE', -9900, 'fp1', 'conciliado', 'f2000000-0000-0000-0000-000000000002');
delete from public.fin_entries where id = 'f2000000-0000-0000-0000-000000000002';
select is((select status from public.fin_statement_lines where id = 'f5000000-0000-0000-0000-000000000001'), 'pendente',
  'lançamento apagado devolve a linha do extrato à fila');
select throws_ok($$insert into public.fin_statement_lines (import_id, account_id, posted_on, description, amount_cents, fingerprint)
  values ('f4000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000001', '2026-03-12', 'ADOBE', -9900, 'fp1')$$,
  '23505', null, 'a mesma linha de extrato não entra duas vezes');

-- Lote de importação: desfazer apaga o que criou e devolve o que alterou.
insert into public.fin_import_batches (id, label) values ('f6000000-0000-0000-0000-000000000001', 'Planilha 2025');
insert into public.fin_entries (kind, description, amount_cents, entry_date, status, account_id, batch_id) values
  ('saida', 'Aluguel', 200000, '2025-12-05', 'pago', 'f0000000-0000-0000-0000-000000000002', 'f6000000-0000-0000-0000-000000000001');
insert into public.fin_import_changes (batch_id, table_name, row_id, before) values
  ('f6000000-0000-0000-0000-000000000001', 'fin_entries', 'f2000000-0000-0000-0000-000000000001',
    '{"description":"Projeto X","category_id":"f1000000-0000-0000-0000-000000000001","notes":null}');
update public.fin_entries set description = 'Projeto X (renomeado)' where id = 'f2000000-0000-0000-0000-000000000001';
select is((public.fin_undo_batch('f6000000-0000-0000-0000-000000000001') ->> 'entries_removed')::int, 1,
  'desfazer o lote apaga o lançamento que ele criou');
select is((select description from public.fin_entries where id = 'f2000000-0000-0000-0000-000000000001'), 'Projeto X',
  'desfazer o lote devolve o que ele alterou');
select throws_ok($$select public.fin_undo_batch('f6000000-0000-0000-0000-000000000001')$$,
  '22023', null, 'lote já desfeito não se desfaz de novo');

reset role;
select is(public.rate_hit('teste', 2, 60) and public.rate_hit('teste', 2, 60), true, 'limite permite até o máximo');
select is(public.rate_hit('teste', 2, 60), false, 'limite recusa acima do máximo');

select * from finish();
rollback;
