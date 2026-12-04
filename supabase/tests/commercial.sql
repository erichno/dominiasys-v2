-- Testes de clientes, propostas e contratos no banco (pgTAP): npm run db:test
begin;
select plan(39);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica;
delete from public.client_intakes;
delete from public.contracts;
delete from public.contract_templates;
delete from public.proposal_items;
delete from public.proposals;
delete from public.client_contacts;
delete from public.clients;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: editor (admin), leitor (ver), bloqueado (nenhum).
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000c1', 'editor@test.local', '{"name":"Edu Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c2', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000c3', 'bloqueado@test.local', '{"name":"Bia Bloqueada"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000c1';
update public.profiles set permissions = '{"clientes":"view","propostas":"view","contratos":"view"}' where id = '00000000-0000-0000-0000-0000000000c2';
update public.profiles set permissions = '{"clientes":"none","propostas":"none","contratos":"none"}' where id = '00000000-0000-0000-0000-0000000000c3';

-- Registro -----------------------------------------------------------------------------------------
select is((select admin_level::int * 10 + staff_level::int from public.features where key = 'clientes'), 21, 'clientes: admin edita, equipe vê');
select is((select admin_level::int * 10 + staff_level::int from public.features where key = 'propostas'), 21, 'propostas: admin edita, equipe vê');
select is((select admin_level::int * 10 + staff_level::int from public.features where key = 'contratos'), 20, 'contratos: equipe sem acesso por padrão');

-- Quem edita ---------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c1","role":"authenticated"}', true);

select lives_ok($$insert into public.clients (id, name, document, email, stage) values
  ('50000000-0000-0000-0000-000000000001', 'Acme Ltda', '11222333000181', 'contato@acme.com', 'ativo')$$, 'cria cliente');
select is((select created_by from public.clients where id = '50000000-0000-0000-0000-000000000001'),
  '00000000-0000-0000-0000-0000000000c1'::uuid, 'created_by vem do login');
select throws_ok($$insert into public.clients (name, document) values ('Outra', '11222333000181')$$,
  '23505', null, 'documento duplicado é recusado');
select throws_ok($$insert into public.clients (name, document) values ('Curto', '123')$$,
  '23514', null, 'documento com tamanho errado é recusado');
select throws_ok($$insert into public.clients (name, created_by) values ('Forjado', '00000000-0000-0000-0000-0000000000c2')$$,
  '42501', null, 'navegador não escolhe o autor do cliente');
select throws_ok($$delete from public.clients where id = '50000000-0000-0000-0000-000000000001'$$,
  '42501', null, 'cliente não se exclui (arquiva-se)');

-- Contato principal: só um por cliente.
insert into public.client_contacts (id, client_id, name, is_primary) values
  ('51000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001', 'Ana', true);
insert into public.client_contacts (id, client_id, name, is_primary) values
  ('51000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', 'Beto', true);
select is((select name from public.client_contacts where client_id = '50000000-0000-0000-0000-000000000001' and is_primary),
  'Beto', 'marcar outro contato principal desmarca o anterior');

-- Proposta salva por inteiro ----------------------------------------------------------------------
select lives_ok($$select public.proposal_save(null,
  '{"client_id":"50000000-0000-0000-0000-000000000001","title":"Portal do cliente","discount_cents":1000}'::jsonb,
  '[{"line":"solutions","billing":"unico","title":"Desenvolvimento","quantity":1,"unit_cents":500000},
    {"line":"consulting","billing":"hora","title":"Diagnóstico","quantity":10,"unit_cents":30000}]'::jsonb)$$,
  'cria proposta com itens');
select is((select count(*)::int from public.proposal_items), 2, 'itens gravados');
select cmp_ok((select number from public.proposals), '>', 0, 'proposta numerada pelo servidor');
select throws_ok($$update public.proposals set number = 99$$, '428C9', null, 'navegador não altera a numeração');
select throws_ok($$update public.proposals set status = 'aprovada'$$, 'P0001',
  'Esta mudança de situação da proposta não é permitida.', 'rascunho não vira aprovada direto');

select lives_ok($$select public.proposal_save((select id from public.proposals),
  '{"client_id":"50000000-0000-0000-0000-000000000001","title":"Portal do cliente v2"}'::jsonb,
  '[{"line":"solutions","billing":"mensal","title":"Sustentação","quantity":1,"unit_cents":90000}]'::jsonb)$$,
  'editar a proposta troca os itens');
select is((select count(*)::int from public.proposal_items), 1, 'itens antigos substituídos');

update public.proposals set status = 'enviada';
select isnt((select sent_at from public.proposals), null, 'enviar carimba a data (servidor)');
select throws_ok($$update public.proposals set title = 'Mudou'$$, 'P0001',
  'Só propostas em rascunho podem ser editadas. Reabra a proposta para alterar.', 'enviada fica congelada');
select throws_ok($$delete from public.proposal_items$$, 'P0001', null, 'itens da enviada ficam congelados');
delete from public.proposals;
select is((select count(*)::int from public.proposals), 1, 'só rascunho se exclui (enviada permanece)');

-- Contrato exige proposta aprovada
select throws_ok($$insert into public.contracts (client_id, proposal_id, title, body) values
  ('50000000-0000-0000-0000-000000000001', (select id from public.proposals), 'Contrato', 'Texto')$$,
  'P0001', 'Só uma proposta aprovada gera contrato.', 'proposta não aprovada não gera contrato');
select is((select count(*)::int from public.contract_sources()), 0, 'nenhuma proposta pronta para contrato');

update public.proposals set status = 'aprovada';
select isnt((select decided_at from public.proposals), null, 'aprovar carimba a decisão');
select is((select count(*)::int from public.contract_sources()), 1, 'proposta aprovada fica disponível para contrato');
select is((public.contract_source((select id from public.proposals)) -> 'client' ->> 'name'), 'Acme Ltda',
  'dados do cliente vêm junto da proposta');
select is((public.contract_source((select id from public.proposals)) -> 'client' -> 'contact' ->> 'name'), 'Beto',
  'contato principal vem junto');

select lives_ok($$insert into public.contracts (id, client_id, proposal_id, title, body, value_cents) values
  ('60000000-0000-0000-0000-000000000001', '50000000-0000-0000-0000-000000000001',
   (select id from public.proposals), 'Contrato Acme', 'Texto do contrato', 90000)$$, 'gera contrato da proposta aprovada');
select throws_ok($$insert into public.contracts (client_id, proposal_id, title, body) values
  ('50000000-0000-0000-0000-000000000001', (select id from public.proposals), 'Outro', 'Texto')$$,
  '23505', null, 'uma proposta tem um contrato vigente');
select is((select count(*)::int from public.contract_sources()), 0, 'proposta contratada sai da lista');

-- Ciclo do contrato
update public.contracts set status = 'enviado';
select throws_ok($$update public.contracts set body = 'Alterado'$$, 'P0001',
  'Só contratos em rascunho podem ser editados. Reabra o contrato para alterar.', 'enviado fica congelado');
select throws_ok($$update public.contracts set status = 'assinado'$$, 'P0001',
  'Informe quem assinou o contrato.', 'assinar exige o nome de quem assinou');
update public.contracts set status = 'assinado', signed_by = 'Ana Souza';
select isnt((select signed_on from public.contracts), null, 'assinatura registra a data');
select throws_ok($$update public.contracts set status = 'cancelado', cancel_reason = 'x'$$, 'P0001',
  'Contrato assinado ou cancelado não pode ser alterado.', 'contrato assinado é definitivo');

-- Quem só vê ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c2","role":"authenticated"}', true);
select is((select count(*)::int from public.clients), 1, 'quem vê lista os clientes');
select throws_ok($$insert into public.clients (name) values ('Não pode')$$, '42501', null, 'quem só vê não cria cliente');
select throws_ok($$select public.contract_client('50000000-0000-0000-0000-000000000001')$$, '42501', null, 'gerar contrato exige editar contratos');
select is((select count(*)::int from public.contract_sources()), 0, 'quem só vê não lista propostas para contrato');

-- Sem acesso ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000c3","role":"authenticated"}', true);
select is((select count(*)::int from public.clients) + (select count(*)::int from public.proposals) + (select count(*)::int from public.contracts) + (select count(*)::int from public.client_options()), 0,
  'sem acesso não vê nada do comercial');

reset role;

select * from finish();
rollback;
