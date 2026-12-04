-- Testes de dados do contrato, ficha pública e propostas com planos alternativos (pgTAP): npm run db:test
begin;
select plan(43);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica;
delete from public.client_intakes;
delete from public.contracts;
delete from public.contract_templates;
delete from public.proposal_templates;
delete from public.proposal_items;
delete from public.proposals;
delete from public.client_contacts;
delete from public.clients;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000d1', 'editor@test.local', '{"name":"Edu Editor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d2', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000d3', 'bloqueado@test.local', '{"name":"Bia Bloqueada"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000d1';
update public.profiles set permissions = '{"clientes":"view","propostas":"view","contratos":"view","empresa":"view"}' where id = '00000000-0000-0000-0000-0000000000d2';
update public.profiles set permissions = '{"clientes":"none","propostas":"none","contratos":"none","empresa":"none"}' where id = '00000000-0000-0000-0000-0000000000d3';

select is((select admin_level::int * 10 + staff_level::int from public.features where key = 'empresa'), 20, 'empresa: admin edita, equipe sem acesso');

-- Ficha pública (anon) -----------------------------------------------------------------------------
set local role anon;

select lives_ok($$select public.submit_client_intake(
  '{"kind":"empresa","name":"Marketing Exemplo Ltda","document":"11.222.333/0001-81","email":"Contato@Exemplo.com",
    "street":"Rua das Flores","number":"249","district":"Centro","zip":"12242-100","city":"São José dos Campos","state":"sp",
    "rep_name":"Maria Exemplo","rep_document":"529.982.247-25","rep_role":"Sócia","contact_name":"Maria Exemplo"}'::jsonb)$$,
  'anon envia a ficha');
select throws_ok($$select count(*) from public.client_intakes$$, '42501', null, 'anon não lê a tabela de fichas');
select throws_ok($$insert into public.client_intakes (name) values ('direto')$$, '42501', null, 'anon não escreve direto na tabela');
select throws_ok($$select public.intake_convert('00000000-0000-0000-0000-000000000000')$$, '42501', null, 'anon não converte ficha');

select lives_ok($$select public.submit_client_intake('{"name":"Robô","document":"11222333000181","email":"a@b.co"}'::jsonb, 'http://spam')$$,
  'campo-armadilha preenchido: aceita em silêncio');
select throws_ok($$select public.submit_client_intake('{"name":"","document":"11222333000181","email":"a@b.co"}'::jsonb)$$,
  'P0001', 'Informe o nome ou a razão social.', 'nome é obrigatório');
select throws_ok($$select public.submit_client_intake('{"name":"X","document":"123","email":"a@b.co"}'::jsonb)$$,
  'P0001', 'Informe o CNPJ (14 números) ou o CPF (11 números).', 'documento com tamanho errado é recusado');
select throws_ok($$select public.submit_client_intake('{"name":"X","document":"11222333000181","email":"sem-arroba"}'::jsonb)$$,
  'P0001', 'Informe um e-mail válido.', 'e-mail inválido é recusado');
select throws_ok($$select public.submit_client_intake('{"name":"X","document":"11222333000181","email":"a@b.co","zip":"123"}'::jsonb)$$,
  'P0001', 'CEP inválido (8 números).', 'CEP inválido é recusado');
select throws_ok($$select public.submit_client_intake(jsonb_build_object('name', repeat('a', 121), 'document', '11222333000181', 'email', 'a@b.co'))$$,
  'P0001', null, 'campo acima do limite é recusado');
select throws_ok($$select public.submit_client_intake(jsonb_build_object('name', 'X', 'document', '11222333000181', 'email', 'a@b.co', 'message', repeat('a', 11000)))$$,
  'P0001', null, 'envio grande demais é recusado');

reset role;
select is((select count(*)::int from public.client_intakes), 1, 'só a ficha válida foi gravada (robô e inválidas não)');
select is((select email from public.client_intakes), 'contato@exemplo.com', 'e-mail normalizado em minúsculas');
select is((select state from public.client_intakes), 'SP', 'UF normalizada em maiúsculas');
select is((select document from public.client_intakes), '11222333000181', 'documento guardado só com dígitos');

-- Freio global de envios
insert into public.client_intakes (name, document) select 'Lote ' || g, '11222333000181' from generate_series(1, 59) g;
set local role anon;
select throws_ok($$select public.submit_client_intake('{"name":"Mais um","document":"11222333000181","email":"a@b.co"}'::jsonb)$$,
  'P0001', 'Muitos envios no momento. Tente novamente mais tarde ou fale com a Domínia.', 'freio de envios por hora');
reset role;
delete from public.client_intakes where name like 'Lote %';

-- Fila de revisão ---------------------------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d2","role":"authenticated"}', true);
select is((select count(*)::int from public.client_intakes), 0, 'quem só vê clientes não vê a fila');
select throws_ok($$select public.intake_convert((select id from public.client_intakes limit 1))$$, '42501', null, 'quem só vê não converte');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select is((select count(*)::int from public.client_intakes where status = 'pendente'), 1, 'editor vê a ficha pendente');
select lives_ok($$select public.intake_convert((select id from public.client_intakes where status = 'pendente'))$$, 'editor converte a ficha');
select is((select name || '/' || stage || '/' || rep_name || '/' || zip from public.clients),
  'Marketing Exemplo Ltda/lead/Maria Exemplo/12242100', 'cliente criado com endereço e representante');
select is((select name from public.client_contacts where is_primary), 'Maria Exemplo', 'contato principal criado');
select is((select status from public.client_intakes), 'convertida', 'ficha marcada como convertida');
select is((select client_id from public.client_intakes), (select id from public.clients), 'ficha aponta para o cliente');
select throws_ok($$select public.intake_convert((select id from public.client_intakes))$$, 'P0001',
  'Esta ficha já foi tratada.', 'não converte duas vezes');

-- Ficha repetida de um cliente que já existe: a conversão avisa; descartar funciona.
reset role;
insert into public.client_intakes (id, name, document) values ('70000000-0000-0000-0000-000000000001', 'Repetida', '11222333000181');
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select throws_ok($$select public.intake_convert('70000000-0000-0000-0000-000000000001')$$, 'P0001',
  'Já existe um cliente com este CNPJ/CPF. Descarte a ficha ou atualize o cliente existente.', 'documento já cadastrado');
select lives_ok($$select public.intake_discard('70000000-0000-0000-0000-000000000001', 'Duplicada')$$, 'descarta a ficha');
select is((select status || '/' || discard_reason from public.client_intakes where id = '70000000-0000-0000-0000-000000000001'),
  'descartada/Duplicada', 'descarte registra o motivo');

-- Dados do cliente para o contrato
select is((public.contract_client((select id from public.clients)) ->> 'street'), 'Rua das Flores', 'contrato recebe o endereço');
select is((public.contract_client((select id from public.clients)) ->> 'rep_document'), '52998224725', 'contrato recebe o CPF do representante');
select throws_ok($$update public.clients set rep_document = '123'$$, '23514', null, 'CPF do representante com tamanho errado é recusado');

-- Perfil da empresa --------------------------------------------------------------------------------
select lives_ok($$update public.company_profile set legal_name = 'Domínia Teste Ltda', document = '11222333000181', pix_key = '11222333000181'$$,
  'admin edita o perfil da empresa');
select is((public.company_for_documents() ->> 'legal_name'), 'Domínia Teste Ltda', 'documentos leem o perfil');
select isnt((select updated_by from public.company_profile), null, 'quem alterou fica registrado');
select throws_ok($$insert into public.company_profile (id, legal_name) values (false, 'outra')$$, '42501', null, 'perfil é linha única (não se insere)');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d3","role":"authenticated"}', true);
select throws_ok($$select public.company_for_documents()$$, '42501', null, 'sem acesso não lê o perfil');
select is((select count(*)::int from public.company_profile), 0, 'sem acesso não vê a tabela do perfil');

-- Propostas com planos alternativos ---------------------------------------------------------------
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000d1","role":"authenticated"}', true);
select lives_ok($$select public.proposal_save(null,
  jsonb_build_object('client_id', (select id from public.clients), 'title', 'Manutenção', 'body', 'Condições gerais'),
  '[{"line":"solutions","billing":"mensal","title":"Plano A","quantity":1,"unit_cents":60000,"alternative":true},
    {"line":"solutions","billing":"mensal","title":"Plano B","quantity":1,"unit_cents":90000,"alternative":true}]'::jsonb)$$,
  'salva proposta com planos alternativos e texto');
update public.proposals set status = 'enviada';
select throws_ok($$update public.proposals set status = 'aprovada'$$, 'P0001',
  'Escolha qual plano o cliente aprovou.', 'aprovar exige escolher o plano');
select throws_ok($$update public.proposals set chosen_item_id = (select id from public.proposal_items limit 1)$$, 'P0001',
  'O plano escolhido só é definido ao aprovar a proposta.', 'plano só se escolhe na aprovação');
update public.proposals set status = 'aprovada', chosen_item_id = (select id from public.proposal_items where title = 'Plano B');
select is(jsonb_array_length(public.contract_source((select id from public.proposals)) -> 'items'), 1, 'contrato recebe só o plano escolhido');
select is((public.contract_source((select id from public.proposals)) -> 'items' -> 0 ->> 'title'), 'Plano B', 'o plano escolhido é o B');

select * from finish();
rollback;
