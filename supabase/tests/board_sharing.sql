-- Testes do compartilhamento de quadros e das notificações (pgTAP): npm run db:test
begin;
select plan(44);

set local session_replication_role = replica;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: dono (admin, quem compartilha), equipe, superadmin e três convidados.
--   g1 participa do Quadro A; g2 do Quadro B; g3 não participa de nenhum.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'dono@test.local', '{"name":"Dora Dona"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'equipe@test.local', '{"name":"Eva Equipe"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c3', 'g1@test.local', '{"name":"Gabi Convidada"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c4', 'g2@test.local', '{"name":"Gui Convidado"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c5', 'g3@test.local', '{"name":"Gio Sem Quadro"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c6', 'super@test.local', '{"name":"Sol Superadmin"}', 'authenticated', 'authenticated');

update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000c6';
update public.profiles set role = 'collaborator', permissions = '{}'
  where id in ('00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000c5');

insert into public.boards (id, title) values
  ('11000000-0000-0000-0000-00000000000a', 'Quadro A'),
  ('11000000-0000-0000-0000-00000000000b', 'Quadro B');
insert into public.board_columns (id, board_id, title, position) values
  ('21000000-0000-0000-0000-00000000000a', '11000000-0000-0000-0000-00000000000a', 'A fazer', 1024),
  ('21000000-0000-0000-0000-00000000000b', '11000000-0000-0000-0000-00000000000b', 'A fazer', 1024);
insert into public.cards (id, board_id, column_id, title) values
  ('41000000-0000-0000-0000-00000000000a', '11000000-0000-0000-0000-00000000000a', '21000000-0000-0000-0000-00000000000a', 'Card do A'),
  ('41000000-0000-0000-0000-00000000000b', '11000000-0000-0000-0000-00000000000b', '21000000-0000-0000-0000-00000000000b', 'Card do B');
insert into public.board_members (board_id, user_id, added_by) values
  ('11000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000c3', '00000000-0000-0000-0000-0000000000c1'),
  ('11000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c4', '00000000-0000-0000-0000-0000000000c1');

-- Papel e permissões -------------------------------------------------------------------------------------
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000c3', 'quadros'), 0,
  'convidado não tem nenhuma funcionalidade do painel');
select throws_ok($$update public.profiles set permissions = '{"quadros":"edit"}' where id = '00000000-0000-0000-0000-0000000000c3'$$,
  '23514', null, 'convidado não recebe ajuste individual de permissão');

-- O que o convidado enxerga ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);

select is((select array_agg(title) from public.boards), array['Quadro A'], 'convidado vê só o quadro em que foi incluído');
select is((select count(*)::int from public.board_columns), 1, 'vê só as colunas dele');
select is((select array_agg(title) from public.cards), array['Card do A'], 'vê só os cards dele');
select is(public.board_level('11000000-0000-0000-0000-00000000000a'), 1, 'nível 1 (ver) no quadro dele');
select is(public.board_level('11000000-0000-0000-0000-00000000000b'), 0, 'nível 0 no quadro dos outros');
select is((select count(*)::int from public.profiles), 1, 'não lê o perfil de ninguém além do próprio');
select is((select count(*)::int from public.board_members), 1, 'vê só a própria participação');
select is((select array_agg(full_name order by full_name) from public.board_people('11000000-0000-0000-0000-00000000000a')),
  array['Dora Dona', 'Eva Equipe', 'Gabi Convidada', 'Sol Superadmin'], 'pessoas do quadro: equipe e participantes');
select is((select count(*)::int from public.board_people('11000000-0000-0000-0000-00000000000b')), 0,
  'quadro alheio não revela pessoas');

-- ... e o que ele NÃO faz.
select throws_ok($$insert into public.cards (board_id, column_id, title)
  values ('11000000-0000-0000-0000-00000000000a', '21000000-0000-0000-0000-00000000000a', 'Intruso')$$,
  '42501', null, 'convidado não cria card');
select lives_ok($$update public.cards set title = 'Mudado' where id = '41000000-0000-0000-0000-00000000000a'$$,
  'tentar editar o card não dá erro, mas não altera nada (conferido adiante)');
select lives_ok($$delete from public.cards where id = '41000000-0000-0000-0000-00000000000a'$$,
  'tentar excluir o card não dá erro, mas não apaga nada (conferido adiante)');
select throws_ok($$insert into public.board_columns (board_id, title) values ('11000000-0000-0000-0000-00000000000a', 'Nova')$$,
  '42501', null, 'convidado não cria coluna');
select throws_ok($$insert into public.board_members (board_id, user_id)
  values ('11000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000c3')$$,
  '42501', null, 'convidado não se inclui em outro quadro');
select throws_ok($$update public.board_members set added_by = null where user_id = '00000000-0000-0000-0000-0000000000c3'$$,
  '42501', null, 'convidado não mexe na própria participação');

-- Comentários --------------------------------------------------------------------------------------------------
select lives_ok($$insert into public.card_comments (card_id, content)
  values ('41000000-0000-0000-0000-00000000000a', 'Posso ajudar com isto.')$$, 'convidado comenta no quadro dele');
select throws_ok($$insert into public.card_comments (card_id, content)
  values ('41000000-0000-0000-0000-00000000000b', 'Invasão')$$, '42501', null, 'não comenta no quadro dos outros');
select throws_ok($$insert into public.card_comments (card_id, content, user_id)
  values ('41000000-0000-0000-0000-00000000000a', 'Em nome de outro', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'não comenta em nome de outra pessoa');

-- Entrada no quadro --------------------------------------------------------------------------------------------
select lives_ok($$select public.board_visit('11000000-0000-0000-0000-00000000000a')$$, 'registra a entrada');
select lives_ok($$select public.board_visit('11000000-0000-0000-0000-00000000000b')$$, 'quadro que não é dele: sem efeito e sem erro');
select is((select visits from public.board_members), 1, 'primeira entrada conta uma visita');
select isnt((select first_seen_at from public.board_members), null, 'guarda a primeira visita');
select public.board_visit('11000000-0000-0000-0000-00000000000a');
select is((select visits from public.board_members), 1, 'recarregar a página não conta outra visita');

-- Notificações: quem é avisado ---------------------------------------------------------------------------------
select is((select count(*)::int from public.notifications), 0, 'convidado não recebe nem lê notificações');

reset role;
select is((select title from public.cards where id = '41000000-0000-0000-0000-00000000000a'), 'Card do A',
  'o card continua como estava e existe');
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000c1'), 2,
  'quem compartilhou recebe: a entrada e o comentário (e só uma entrada)');
select is((select title from public.notifications where kind = 'board_visit'), 'Gabi Convidada entrou no quadro pela primeira vez',
  'aviso de entrada diz quem entrou');
select is((select link from public.notifications where kind = 'card_comment'),
  '/painel/quadros/11000000-0000-0000-0000-00000000000a?card=41000000-0000-0000-0000-00000000000a',
  'aviso de comentário leva ao card');
select ok((select body from public.notifications where kind = 'card_comment') like '%Posso ajudar com isto.%',
  'aviso de comentário traz o texto');
select is((select count(*)::int from public.notifications where user_id <> '00000000-0000-0000-0000-0000000000c1'), 0,
  'ninguém mais é avisado');

-- Volta depois de horas: novo aviso. Comentário da equipe: nenhum aviso.
update public.board_members set last_seen_at = now() - interval '4 hours'
  where user_id = '00000000-0000-0000-0000-0000000000c3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select public.board_visit('11000000-0000-0000-0000-00000000000a');
reset role;
select is((select count(*)::int from public.notifications where kind = 'board_visit'), 2, 'voltar depois de horas avisa de novo');
select is((select visits from public.board_members where user_id = '00000000-0000-0000-0000-0000000000c3'), 2, 'e conta outra visita');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select lives_ok($$insert into public.card_comments (card_id, content)
  values ('41000000-0000-0000-0000-00000000000a', 'Resposta da equipe')$$, 'equipe comenta');
reset role;
select is((select count(*)::int from public.notifications where kind = 'card_comment'), 1, 'comentário da equipe não gera aviso');

-- A equipe vê as participações; cada um lê só as próprias notificações ------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);
select is((select count(*)::int from public.board_members), 2, 'quem vê os quadros vê quem participa');
select is((select count(*)::int from public.notifications), 3, 'dono lê as próprias notificações');
select lives_ok($$update public.notifications set read_at = now() where kind = 'board_visit'$$, 'marca como lida');
select throws_ok($$update public.notifications set title = 'forjado'$$, '42501', null, 'só a leitura pode ser alterada');
select is((select count(*)::int from public.notifications where read_at is null), 1, 'sobra uma não lida');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select is((select count(*)::int from public.notifications), 0, 'a equipe não lê as notificações do dono');

-- Convidado desativado perde o acesso na hora ---------------------------------------------------------------------
reset role;
update public.profiles set active = false where id = '00000000-0000-0000-0000-0000000000c3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select is((select count(*)::int from public.boards), 0, 'convidado desativado não vê nada');

-- Sem quem compartilhou (conta apagada), o aviso vai para os superadmins --------------------------------------------
reset role;
update public.profiles set active = true where id = '00000000-0000-0000-0000-0000000000c3';
update public.board_members set added_by = null, last_seen_at = now() - interval '1 day'
  where user_id = '00000000-0000-0000-0000-0000000000c3';
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select public.board_visit('11000000-0000-0000-0000-00000000000a');
reset role;
select is((select count(*)::int from public.notifications where user_id = '00000000-0000-0000-0000-0000000000c6'), 1,
  'sem quem compartilhou, o superadmin é avisado');

select * from finish();
rollback;
