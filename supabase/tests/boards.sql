-- Testes dos quadros no banco (pgTAP): npm run db:test
begin;
select plan(40);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: editor (admin), equipe (herda "editar"), leitor (ajuste: ver), bloqueado (ajuste: nenhum), inativo.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000b1', 'editor@test.local', '{"name":"Edu Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b2', 'equipe@test.local', '{"name":"Eva Equipe"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b3', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b4', 'bloqueado@test.local', '{"name":"Bia Bloqueada"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000b5', 'inativo@test.local', '{"name":"Ivo Inativo"}', 'authenticated', 'authenticated');

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000b1';
update public.profiles set permissions = '{"quadros":"view"}' where id = '00000000-0000-0000-0000-0000000000b3';
update public.profiles set permissions = '{"quadros":"none"}' where id = '00000000-0000-0000-0000-0000000000b4';
update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000b5';

-- Dois quadros com duas colunas cada (montados como dono, sem passar pelas regras do navegador).
insert into public.boards (id, title) values
  ('10000000-0000-0000-0000-000000000001', 'Quadro A'),
  ('10000000-0000-0000-0000-000000000002', 'Quadro B');
insert into public.board_columns (id, board_id, title, position, is_done_column) values
  ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'A fazer', 1024, false),
  ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', 'Concluído', 2048, true),
  ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000002', 'Outra', 1024, false);
insert into public.board_labels (id, board_id, name) values
  ('30000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'Urgente'),
  ('30000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000002', 'Do outro quadro');

-- Registro da funcionalidade -------------------------------------------------------------------
select is((select admin_level::int * 10 + staff_level::int from public.features where key = 'quadros'), 22,
  'quadros: admin e equipe editam por padrão');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000b2', 'quadros'), 2, 'equipe herda editar');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000b3', 'quadros'), 1, 'ajuste individual: ver');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000b4', 'quadros'), 0, 'ajuste individual: nenhum');

-- Quem edita ---------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select lives_ok($$insert into public.boards (id, title, board_type) values ('10000000-0000-0000-0000-000000000003', 'Novo', 'scrum')$$,
  'quem edita cria quadro');
select is((select created_by from public.boards where id = '10000000-0000-0000-0000-000000000003'),
  '00000000-0000-0000-0000-0000000000b1'::uuid, 'created_by vem do login');
select throws_ok($$insert into public.boards (title, created_by) values ('Forjado', '00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'navegador não escolhe o autor do quadro');
select throws_ok($$insert into public.boards (title) values ('   ')$$, '23514', null, 'título em branco é recusado');

-- Cards: numeração, coluna do quadro certo, conclusão.
select lives_ok($$insert into public.cards (id, board_id, column_id, title) values
  ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Primeiro')$$,
  'quem edita cria card');
select lives_ok($$insert into public.cards (id, board_id, column_id, title) values
  ('40000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'Segundo')$$,
  'cria o segundo card');
select is((select array_agg(card_number order by card_number) from public.cards where board_id = '10000000-0000-0000-0000-000000000001'),
  array[1, 2], 'cards são numerados por quadro');
select throws_ok($$insert into public.cards (board_id, column_id, title) values
  ('10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000003', 'Coluna alheia')$$,
  'P0001', 'A coluna não pertence ao quadro do card.', 'coluna de outro quadro é recusada');
select throws_ok($$update public.cards set card_number = 99 where id = '40000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'navegador não altera a numeração');

update public.cards set column_id = '20000000-0000-0000-0000-000000000002' where id = '40000000-0000-0000-0000-000000000001';
select isnt((select completed_at from public.cards where id = '40000000-0000-0000-0000-000000000001'), null,
  'entrar em coluna "concluído" marca a conclusão');
update public.cards set column_id = '20000000-0000-0000-0000-000000000001' where id = '40000000-0000-0000-0000-000000000001';
select is((select completed_at from public.cards where id = '40000000-0000-0000-0000-000000000001'), null,
  'sair dela limpa a conclusão');

-- Histórico gravado pelos gatilhos.
select is((select count(*)::int from public.card_activity_log
  where card_id = '40000000-0000-0000-0000-000000000001' and action = 'moved' and old_value = 'A fazer' and new_value = 'Concluído'), 1,
  'mover registra as colunas (por nome)');
update public.cards set priority = 'urgent' where id = '40000000-0000-0000-0000-000000000001';
select is((select new_value from public.card_activity_log
  where card_id = '40000000-0000-0000-0000-000000000001' and action = 'priority_changed'), 'urgent', 'prioridade registrada');
select throws_ok($$insert into public.card_activity_log (card_id, board_id, action)
  values ('40000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000001', 'created')$$,
  '42501', null, 'navegador não escreve no histórico');

-- História e cards filhos.
select lives_ok($$insert into public.cards (id, board_id, column_id, title, card_type) values
  ('40000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000001', '20000000-0000-0000-0000-000000000001', 'História', 'historia')$$,
  'cria uma história');
select lives_ok($$update public.cards set parent_card_id = '40000000-0000-0000-0000-000000000003' where id = '40000000-0000-0000-0000-000000000002'$$,
  'um card pode ser filho de uma história');
select throws_ok($$update public.cards set parent_card_id = '40000000-0000-0000-0000-000000000002' where id = '40000000-0000-0000-0000-000000000001'$$,
  'P0001', 'Só um card do tipo história pode ter cards filhos.', 'só história é pai');
select throws_ok($$update public.cards set card_type = 'tarefa' where id = '40000000-0000-0000-0000-000000000003'$$,
  'P0001', null, 'história com filhos não muda de tipo');

-- Rótulos e responsáveis.
select lives_ok($$insert into public.card_labels (card_id, label_id) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000001')$$, 'aplica rótulo do próprio quadro');
select throws_ok($$insert into public.card_labels (card_id, label_id) values
  ('40000000-0000-0000-0000-000000000001', '30000000-0000-0000-0000-000000000002')$$,
  'P0001', 'O rótulo não pertence ao quadro do card.', 'rótulo de outro quadro é recusado');
insert into public.card_assignees (card_id, user_id) values
  ('40000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-0000000000b2');
select is((select new_value from public.card_activity_log
  where card_id = '40000000-0000-0000-0000-000000000001' and action = 'assignee_added'), 'Eva Equipe', 'responsável registrado com o nome');
select lives_ok($$delete from public.boards where id = '10000000-0000-0000-0000-000000000001'$$,
  'excluir o quadro leva cards, responsáveis e histórico em cascata');

-- Comentário não pode ser forjado em nome de outra pessoa.
select throws_ok($$insert into public.card_comments (card_id, content, user_id)
  values ('40000000-0000-0000-0000-000000000001', 'x', '00000000-0000-0000-0000-0000000000b2')$$,
  '42501', null, 'navegador não escolhe o autor do comentário');

-- Quem só vê ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);
select is((select count(*)::int from public.boards), 2, 'quem vê lista os quadros');
select throws_ok($$insert into public.boards (title) values ('Não pode')$$, '42501', null, 'quem só vê não cria quadro');
select is((select count(*)::int from public.board_people()), 3, 'pessoas atribuíveis: só quem vê os quadros e está ativo');

-- Sem acesso ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b4","role":"authenticated"}', true);
select is((select count(*)::int from public.boards), 0, 'sem acesso não lista quadros');
select is((select count(*)::int from public.board_people()), 0, 'sem acesso não lista pessoas');

-- Importar lista como cards (create_cards_bulk) ---------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);

select is((select count(*)::int from public.create_cards_bulk('10000000-0000-0000-0000-000000000002', $$[
  {"column_id":"20000000-0000-0000-0000-000000000003","title":"  Revisar proposta ","description":"Ver o escopo","priority":"high","due_date":"2026-12-20","assignee_ids":["00000000-0000-0000-0000-0000000000b2"]},
  {"column_id":"20000000-0000-0000-0000-000000000003","title":"Enviar contrato"}
]$$::jsonb)), 2, 'cria os cards da lista de uma vez');
select is((select max(card_number) - min(card_number) from public.cards where title in ('Revisar proposta', 'Enviar contrato')),
  1, 'os cards importados recebem números seguidos do quadro');
select is((select concat_ws('|', title, priority, due_date, description) from public.cards where title = 'Revisar proposta'),
  'Revisar proposta|high|2026-12-20|Ver o escopo', 'título aparado e campos gravados');
select is((select count(*)::int from public.card_assignees a join public.cards c on c.id = a.card_id
  where c.title = 'Revisar proposta' and a.user_id = '00000000-0000-0000-0000-0000000000b2'), 1, 'responsável gravado');
select is((select (select position from public.cards where title = 'Enviar contrato') > (select position from public.cards where title = 'Revisar proposta')),
  true, 'cada card entra no fim da coluna, na ordem da lista');

select throws_ok($$select * from public.create_cards_bulk('10000000-0000-0000-0000-000000000002', '[
  {"column_id":"20000000-0000-0000-0000-000000000003","title":"Vale"},
  {"column_id":"20000000-0000-0000-0000-000000000003","title":"Não vale","priority":"altíssima"}]'::jsonb)$$,
  '23514', null, 'um item inválido derruba a lista inteira');
select is((select count(*)::int from public.cards where title = 'Vale'), 0, 'e nada entra pela metade');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b3","role":"authenticated"}', true);
select throws_ok($$select * from public.create_cards_bulk('10000000-0000-0000-0000-000000000002', '[
  {"column_id":"20000000-0000-0000-0000-000000000003","title":"Leitor"}]'::jsonb)$$,
  '42501', null, 'quem só vê não importa cards');

reset role;

select * from finish();
rollback;
