-- Testes do contato pela página principal (pgTAP): npm run db:test
begin;
select plan(23);

set local session_replication_role = replica;
delete from public.notifications;
delete from public.client_intakes;
delete from public.client_contacts;
delete from public.clients;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Equipe: admin (edita clientes), colega que só vê clientes, colega sem acesso, convidado de quadro, inativo.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'admin@test.local', '{"name":"Ada Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'sem@test.local', '{"name":"Seto Sem"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e4', 'convidado@test.local', '{"name":"Gabi Convidada"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e5', 'inativo@test.local', '{"name":"Ivo Inativo"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set permissions = '{"clientes":"view"}' where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set permissions = '{"clientes":"none"}' where id = '00000000-0000-0000-0000-0000000000e3';
update public.profiles set role = 'collaborator', permissions = '{}' where id = '00000000-0000-0000-0000-0000000000e4';
update public.profiles set role = 'admin', active = false where id = '00000000-0000-0000-0000-0000000000e5';

-- Visitante (anon) -------------------------------------------------------------------------------------------
set local role anon;

select lives_ok($$select public.submit_site_contact(
  '{"name":"Ana Souza","email":"ANA@Exemplo.com","phone":"11 99999-0000","interest":"Solutions",
    "message":"Quero automatizar o atendimento."}'::jsonb)$$, 'visitante pede contato (pessoa física)');
select lives_ok($$select public.submit_site_contact(
  '{"name":"Beto Lima","company":"Padaria Boa Massa","email":"beto@padaria.com","interest":"Hackear",
    "message":"Treinar a equipe."}'::jsonb)$$, 'visitante pede contato por uma empresa');
select lives_ok($$select public.submit_site_contact('{"name":"Robô","email":"a@b.co","message":"spam"}'::jsonb, 'http://spam')$$,
  'campo-armadilha preenchido: aceita em silêncio');
select throws_ok($$select public.submit_site_contact('{"name":"","email":"a@b.co","message":"oi"}'::jsonb)$$,
  'P0001', 'Informe seu nome.', 'nome é obrigatório');
select throws_ok($$select public.submit_site_contact('{"name":"X","email":"sem-arroba","message":"oi"}'::jsonb)$$,
  'P0001', 'Informe um e-mail válido.', 'e-mail inválido é recusado');
select throws_ok($$select public.submit_site_contact('{"name":"X","email":"a@b.co","message":"  "}'::jsonb)$$,
  'P0001', 'Conte o que você quer transformar.', 'mensagem é obrigatória');
select throws_ok($$select public.submit_site_contact(jsonb_build_object('name','X','email','a@b.co','message',repeat('a',2001)))$$,
  'P0001', null, 'mensagem acima do limite é recusada');
select throws_ok($$select count(*) from public.client_intakes$$, '42501', null, 'visitante não lê a fila');
select throws_ok($$insert into public.client_intakes (name, source) values ('direto', 'site')$$, '42501', null,
  'visitante não escreve direto na tabela');

reset role;
select is((select count(*)::int from public.client_intakes where source = 'site'), 2, 'só os dois pedidos válidos foram gravados');
select is((select email from public.client_intakes where name = 'Ana Souza'), 'ana@exemplo.com', 'e-mail em minúsculas');
select is((select kind from public.client_intakes where name = 'Ana Souza'), 'pessoa', 'sem empresa: o cliente é a pessoa');
select is((select contact_name || '|' || contact_email from public.client_intakes where name = 'Padaria Boa Massa'),
  'Beto Lima|beto@padaria.com', 'com empresa: o cliente é a empresa e a pessoa vira o contato');
select is((select interest from public.client_intakes where name = 'Padaria Boa Massa'), '',
  'assunto fora da lista vira "não escolhido"');
select is((select interest from public.client_intakes where name = 'Ana Souza'), 'Solutions', 'assunto válido é guardado');

-- Notificações: só quem edita clientes e está ativo ----------------------------------------------------------
select is((select count(*)::int from public.notifications where kind = 'site_contact' and user_id = '00000000-0000-0000-0000-0000000000e1'), 2,
  'quem edita clientes é avisado de cada contato');
select is((select count(*)::int from public.notifications where user_id in (
  '00000000-0000-0000-0000-0000000000e2', '00000000-0000-0000-0000-0000000000e3',
  '00000000-0000-0000-0000-0000000000e4', '00000000-0000-0000-0000-0000000000e5')), 0,
  'leitor, sem acesso, convidado e inativo não recebem');
select is((select link from public.notifications where title like '%Ana Souza%'), '/painel/clientes/fichas',
  'o aviso leva à fila de fichas');
select is((select title from public.notifications where body like 'Solutions ·%'), 'Novo contato pelo site: Ana Souza',
  'o título traz quem pediu contato');

-- Converter em lead (sem CNPJ/CPF) ----------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);

select lives_ok($$select public.intake_convert((select id from public.client_intakes where name = 'Padaria Boa Massa'))$$,
  'converte o contato do site em cliente, mesmo sem documento');
select is((select stage || '|' || coalesce(document, 'sem') from public.clients where name = 'Padaria Boa Massa'), 'lead|sem',
  'vira lead, sem documento');
select is((select name || '|' || email from public.client_contacts where client_id = (select id from public.clients where name = 'Padaria Boa Massa')),
  'Beto Lima|beto@padaria.com', 'a pessoa vira o contato principal');
select is((select notes from public.clients where name = 'Padaria Boa Massa'), 'Contato pelo site: Treinar a equipe.',
  'a mensagem vai para as observações do cliente');

select * from finish();
rollback;
