-- Testes dos anexos dos cards (pgTAP): npm run db:test
-- Os arquivos em si (Storage) são testados com o serviço de pé; aqui, a tabela e as regras do banco.
begin;
select plan(18);

set local session_replication_role = replica;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: dono (admin), convidado do Quadro A e convidado do Quadro B.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'dono@test.local', '{"name":"Dora Dona"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'ga@test.local', '{"name":"Gabi A"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d3', 'gb@test.local', '{"name":"Gui B"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set role = 'collaborator', permissions = '{}'
  where id in ('00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d3');

insert into public.boards (id, title) values
  ('11000000-0000-0000-0000-0000000000aa', 'Quadro A'), ('11000000-0000-0000-0000-0000000000bb', 'Quadro B');
insert into public.board_columns (id, board_id, title, position) values
  ('21000000-0000-0000-0000-0000000000aa', '11000000-0000-0000-0000-0000000000aa', 'A fazer', 1024),
  ('21000000-0000-0000-0000-0000000000bb', '11000000-0000-0000-0000-0000000000bb', 'A fazer', 1024);
insert into public.cards (id, board_id, column_id, title) values
  ('41000000-0000-0000-0000-0000000000aa', '11000000-0000-0000-0000-0000000000aa', '21000000-0000-0000-0000-0000000000aa', 'Card A'),
  ('41000000-0000-0000-0000-0000000000bb', '11000000-0000-0000-0000-0000000000bb', '21000000-0000-0000-0000-0000000000bb', 'Card B');
insert into public.board_members (board_id, user_id, added_by) values
  ('11000000-0000-0000-0000-0000000000aa', '00000000-0000-0000-0000-0000000000d2', '00000000-0000-0000-0000-0000000000d1'),
  ('11000000-0000-0000-0000-0000000000bb', '00000000-0000-0000-0000-0000000000d3', '00000000-0000-0000-0000-0000000000d1');

-- Equipe ------------------------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);

select lives_ok($$insert into public.card_attachments (id, card_id, file_name, mime_type, size_bytes, storage_path)
  values ('51000000-0000-0000-0000-000000000001', '41000000-0000-0000-0000-0000000000aa', 'Orçamento.xlsx',
    'application/vnd.ms-excel', 2048, '41000000-0000-0000-0000-0000000000aa/51000000-0000-0000-0000-000000000001-Orcamento.xlsx')$$,
  'quem edita os quadros anexa');
select is((select uploaded_by from public.card_attachments), '00000000-0000-0000-0000-0000000000d1',
  'o banco registra quem enviou');
select is((select new_value from public.card_activity_log where action = 'attachment_added'), 'Orçamento.xlsx',
  'o histórico registra o anexo');
select throws_ok($$insert into public.card_attachments (card_id, file_name, size_bytes, storage_path)
  values ('41000000-0000-0000-0000-0000000000aa', 'x.txt', 1, '41000000-0000-0000-0000-0000000000bb/x.txt')$$,
  '23514', null, 'o caminho tem de estar na pasta do próprio card');
select throws_ok($$insert into public.card_attachments (card_id, file_name, size_bytes, storage_path)
  values ('41000000-0000-0000-0000-0000000000aa', 'grande.mov', 52428801, '41000000-0000-0000-0000-0000000000aa/grande.mov')$$,
  '23514', null, 'mais de 50 MB é recusado');
select throws_ok($$insert into public.card_attachments (card_id, file_name, size_bytes, storage_path, uploaded_by)
  values ('41000000-0000-0000-0000-0000000000aa', 'x.txt', 1, '41000000-0000-0000-0000-0000000000aa/x.txt',
    '00000000-0000-0000-0000-0000000000d2')$$,
  '42501', null, 'não dá para informar quem enviou (o banco usa quem está logado)');

-- Limite de 30 por card (já há 1).
insert into public.card_attachments (card_id, file_name, size_bytes, storage_path)
  select '41000000-0000-0000-0000-0000000000aa', 'f' || n || '.txt', 1,
    '41000000-0000-0000-0000-0000000000aa/' || gen_random_uuid() || '-f.txt'
  from generate_series(1, 29) n;
select is((select count(*)::int from public.card_attachments), 30, 'o card chega a 30 anexos');
select throws_ok($$insert into public.card_attachments (card_id, file_name, size_bytes, storage_path)
  values ('41000000-0000-0000-0000-0000000000aa', 'a-mais.txt', 1, '41000000-0000-0000-0000-0000000000aa/a-mais.txt')$$,
  'P0001', 'Cada card aceita até 30 anexos. Remova algum para enviar outro.', 'o 31º é recusado');

-- Caminho -> acesso ------------------------------------------------------------------------------------------
select is(public.attachment_path_level('41000000-0000-0000-0000-0000000000aa/arquivo.txt'), 2,
  'equipe com edição: nível 2 na pasta do card');
select is(public.attachment_path_level('nao-e-um-card/arquivo.txt'), 0, 'pasta que não é um card: nível 0');

select lives_ok($$delete from public.card_attachments where file_name = 'Orçamento.xlsx'$$, 'equipe remove um anexo');
select is((select count(*)::int from public.card_activity_log where action = 'attachment_removed'), 1,
  'o histórico registra a remoção');

-- Convidado do quadro A: vê, não mexe ------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);

select is((select count(*)::int from public.card_attachments), 29, 'convidado vê os anexos do quadro dele');
select is(public.attachment_path_level('41000000-0000-0000-0000-0000000000aa/arquivo.txt'), 1,
  'convidado: nível 1 (só ver) na pasta do card dele');
select throws_ok($$insert into public.card_attachments (card_id, file_name, size_bytes, storage_path)
  values ('41000000-0000-0000-0000-0000000000aa', 'intruso.txt', 1, '41000000-0000-0000-0000-0000000000aa/intruso.txt')$$,
  '42501', null, 'convidado não anexa');
delete from public.card_attachments;
select is((select count(*)::int from public.card_attachments), 29, 'convidado não remove anexos (nada foi apagado)');

-- Convidado do quadro B não enxerga os anexos do A ------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated"}', true);
select is((select count(*)::int from public.card_attachments), 0, 'convidado de outro quadro não vê anexos');
select is(public.attachment_path_level('41000000-0000-0000-0000-0000000000aa/arquivo.txt'), 0,
  'e não tem acesso à pasta do card');

select * from finish();
rollback;
