-- Testes das etapas dos itens da proposta (pgTAP): npm run db:test
begin;
select plan(22);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica;
delete from public.client_intakes;
delete from public.contracts;
delete from public.contract_templates;
delete from public.proposal_steps;
delete from public.proposal_items;
delete from public.proposals;
delete from public.client_contacts;
delete from public.clients;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'editor@test.local', '{"name":"Edu Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'bloqueado@test.local', '{"name":"Bia Bloqueada"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set permissions = '{"clientes":"view","propostas":"view","contratos":"view"}' where id = '00000000-0000-0000-0000-0000000000e2';
update public.profiles set permissions = '{"clientes":"none","propostas":"none","contratos":"none"}' where id = '00000000-0000-0000-0000-0000000000e3';

-- Quem edita ---------------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
insert into public.clients (id, name) values ('50000000-0000-0000-0000-0000000000e1', 'Acme Ltda');

select lives_ok($$select public.proposal_save(null,
  '{"client_id":"50000000-0000-0000-0000-0000000000e1","title":"Plataforma"}'::jsonb,
  '[{"line":"solutions","billing":"unico","title":"Plano Essencial","quantity":1,"unit_cents":0,"alternative":true,
     "steps":[{"title":"Levantamento","description":"Entrevistas e requisitos.","billing":"hora","quantity":20,"unit_cents":15000},
              {"title":"Desenvolvimento","description":"","billing":"hora","quantity":80,"unit_cents":15000}]},
    {"line":"solutions","billing":"unico","title":"Plano Completo","quantity":1,"unit_cents":0,"alternative":true,
     "steps":[{"title":"Levantamento","description":"","billing":"hora","quantity":30,"unit_cents":15000},
              {"title":"Desenvolvimento","description":"","billing":"hora","quantity":160,"unit_cents":15000},
              {"title":"Suporte","description":"Atendimento mensal.","billing":"mensal","quantity":1,"unit_cents":200000}]},
    {"line":"consulting","billing":"unico","title":"Diagnóstico","quantity":1,"unit_cents":300000}]'::jsonb)$$,
  'salva proposta com itens e etapas');
select is((select count(*)::int from public.proposal_items), 3, 'itens gravados');
select is((select count(*)::int from public.proposal_steps), 5, 'etapas gravadas');
select is((select string_agg(s.title, ',' order by s.position)
           from public.proposal_steps s join public.proposal_items i on i.id = s.item_id where i.title = 'Plano Completo'),
  'Levantamento,Desenvolvimento,Suporte', 'etapas mantêm a ordem');
select is((select count(*)::int from public.proposal_steps s join public.proposal_items i on i.id = s.item_id where i.title = 'Diagnóstico'),
  0, 'item sem etapas continua sem etapas');

-- Limites ------------------------------------------------------------------------------------------
select throws_ok($$select public.proposal_save(null,
  '{"client_id":"50000000-0000-0000-0000-0000000000e1","title":"Inválida"}'::jsonb,
  '[{"line":"solutions","billing":"unico","title":"X","quantity":1,"unit_cents":0,
     "steps":[{"title":"Zerada","billing":"hora","quantity":0,"unit_cents":100}]}]'::jsonb)$$,
  '23514', null, 'etapa com quantidade zero é recusada');
select throws_ok($$select public.proposal_save(null,
  '{"client_id":"50000000-0000-0000-0000-0000000000e1","title":"Inválida"}'::jsonb,
  '[{"line":"solutions","billing":"unico","title":"X","quantity":1,"unit_cents":0,
     "steps":[{"title":"Cobrança errada","billing":"anual","quantity":1,"unit_cents":100}]}]'::jsonb)$$,
  '23514', null, 'cobrança desconhecida na etapa é recusada');
select lives_ok($$select public.proposal_save(null,
  jsonb_build_object('client_id', '50000000-0000-0000-0000-0000000000e1', 'title', 'Texto longo'),
  jsonb_build_array(jsonb_build_object('line', 'solutions', 'billing', 'unico', 'title', 'Grande', 'quantity', 1,
    'unit_cents', 100, 'description', repeat('a', 8000),
    'steps', jsonb_build_array(jsonb_build_object('title', 'Etapa', 'billing', 'hora', 'quantity', 1,
      'unit_cents', 100, 'description', repeat('b', 4000))))))$$,
  'aceita explicação longa (8.000 no item e 4.000 na etapa)');
select throws_ok($$select public.proposal_save(null,
  jsonb_build_object('client_id', '50000000-0000-0000-0000-0000000000e1', 'title', 'Longa demais'),
  jsonb_build_array(jsonb_build_object('line', 'solutions', 'billing', 'unico', 'title', 'Grande', 'quantity', 1,
    'unit_cents', 100, 'description', repeat('a', 8001))))$$,
  '23514', null, 'descrição do item acima de 8.000 é recusada');
delete from public.proposals where title in ('Texto longo');

-- Editar troca as etapas ---------------------------------------------------------------------------
select lives_ok($$select public.proposal_save((select id from public.proposals where title = 'Plataforma'),
  '{"client_id":"50000000-0000-0000-0000-0000000000e1","title":"Plataforma"}'::jsonb,
  '[{"line":"solutions","billing":"unico","title":"Plano Essencial","quantity":1,"unit_cents":0,"alternative":true,
     "steps":[{"title":"Tudo em um","billing":"unico","quantity":1,"unit_cents":900000}]},
    {"line":"solutions","billing":"unico","title":"Plano Completo","quantity":1,"unit_cents":0,"alternative":true,
     "steps":[{"title":"Levantamento","billing":"hora","quantity":30,"unit_cents":15000},
              {"title":"Suporte","billing":"mensal","quantity":1,"unit_cents":200000}]}]'::jsonb)$$,
  'editar a proposta troca as etapas');
select is((select count(*)::int from public.proposal_steps s join public.proposal_items i on i.id = s.item_id
           join public.proposals p on p.id = i.proposal_id where p.title = 'Plataforma'), 3, 'etapas antigas saem, só ficam as novas');

-- Contrato recebe as etapas do plano escolhido -----------------------------------------------------
update public.proposals set status = 'enviada' where title = 'Plataforma';
update public.proposals set status = 'aprovada',
  chosen_item_id = (select id from public.proposal_items where title = 'Plano Completo')
  where title = 'Plataforma';
select is(jsonb_array_length(public.contract_source((select id from public.proposals where title = 'Plataforma')) -> 'items'), 2,
  'contrato recebe uma linha por etapa do plano escolhido');
select is((public.contract_source((select id from public.proposals where title = 'Plataforma')) -> 'items' -> 0 ->> 'title'),
  'Plano Completo — Levantamento', 'linha do contrato leva plano e etapa no nome');
select is((public.contract_source((select id from public.proposals where title = 'Plataforma')) -> 'items' -> 1 ->> 'billing'),
  'mensal', 'cada etapa mantém a sua cobrança no contrato');
select is((select count(*)::int from jsonb_array_elements(public.contract_source((select id from public.proposals where title = 'Plataforma')) -> 'items') e
           where e ->> 'title' like 'Plano Essencial%'), 0, 'etapas do plano não escolhido ficam de fora');

-- Congelamento -------------------------------------------------------------------------------------
select throws_ok($$delete from public.proposal_steps$$, 'P0001', null, 'etapas da proposta decidida ficam congeladas');
select throws_ok($$update public.proposal_steps set title = 'Mudou'$$, 'P0001', null, 'etapa não se edita fora do rascunho');
select throws_ok($$insert into public.proposal_steps (item_id, title) values
  ((select id from public.proposal_items where title = 'Plano Completo'), 'Nova')$$, 'P0001', null, 'etapa não se cria fora do rascunho');

-- Quem só vê ----------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
select is((select count(*)::int from public.proposal_steps), 3, 'quem vê lista as etapas');
delete from public.proposal_steps;
select is((select count(*)::int from public.proposal_steps), 3, 'quem só vê não apaga etapas');

-- Sem acesso ---------------------------------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select is((select count(*)::int from public.proposal_steps), 0, 'sem acesso não vê etapas');

-- Visitante (anon) ---------------------------------------------------------------------------------
reset role;
set local role anon;
select throws_ok($$select count(*) from public.proposal_steps$$, '42501', null, 'visitante não lê etapas');

reset role;

select * from finish();
rollback;
