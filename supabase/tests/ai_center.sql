-- Testes da Central de IA no banco (pgTAP): npm run db:test
begin;
select plan(36);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica;
delete from public.ai_model_assignments;
delete from public.ai_models;
delete from public.profiles;
delete from auth.users;
delete from vault.secrets where name like 'ai_provider:%';
update public.ai_providers set connected_at = null, secret_hint = null, models_fetched_at = null, updated_by = null;
set local session_replication_role = origin;

-- Cenário: superadmin, admin com ajuste individual pedindo "ia", equipe.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000e1', 'super@test.local', '{"name":"Super"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e2', 'admin@test.local', '{"name":"Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000e3', 'staff@test.local', '{"name":"Staff"}', 'authenticated', 'authenticated');
update public.profiles set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000e1';
update public.profiles set role = 'admin', permissions = '{"ia":"edit"}' where id = '00000000-0000-0000-0000-0000000000e2';

-- Registro -----------------------------------------------------------------------------------------
select ok((select superadmin_only from public.features where key = 'ia'), 'ia é exclusiva do superadmin');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000e2', 'ia'), 0,
  'ajuste individual não abre a Central de IA para admin');
select ok(exists (select 1 from public.ai_purposes where key = 'padrao'), 'o uso padrão já vem registrado');

-- Chave e catálogo (Edge Function, chave de serviço) -----------------------------------------------
set local role service_role;
select is(public.ai_save_provider('openai', 'sk-test-0000-abcd',
  '[{"id":"gpt-a","label":"GPT A"},{"id":"gpt-b"}]'::jsonb, '00000000-0000-0000-0000-0000000000e1'),
  '{}'::text[], 'conecta o provedor e grava o catálogo');
select is((select secret_hint from public.ai_providers where id = 'openai'), 'abcd', 'guarda só os 4 últimos caracteres');
select is(public.ai_provider_key('openai'), 'sk-test-0000-abcd', 'o gateway lê a chave');
select is((select label from public.ai_models where provider = 'openai' and model_id = 'gpt-b'), 'gpt-b',
  'modelo sem rótulo usa o id');
select throws_ok($$select public.ai_save_provider('openai', 'sk-x', '[]'::jsonb, null)$$, 'P0001', null,
  'chave sem nenhum modelo de texto não é salva');
reset role;

select isnt((select secret from vault.secrets where name = 'ai_provider:openai'), 'sk-test-0000-abcd',
  'a chave fica cifrada no Vault');
select is((select action from public.ai_audit_log where provider = 'openai' order by id desc limit 1),
  'provider.connected', 'conexão vai para a auditoria');

-- Superadmin: lê, escolhe e habilita ---------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);

select is((select count(*)::int from public.ai_providers), 5, 'superadmin vê os provedores');
select throws_ok($$select public.ai_provider_key('openai')$$, '42501', null, 'navegador não lê a chave');
select throws_ok($$select decrypted_secret from vault.decrypted_secrets$$, '42501', null, 'navegador não lê o Vault');
select throws_ok($$select public.ai_save_provider('openai', 'sk-y', '[{"id":"x"}]'::jsonb, null)$$, '42501', null,
  'navegador não grava chave direto');
select throws_ok($$update public.ai_providers set secret_hint = 'zzzz'$$, '42501', null,
  'navegador não altera provedores');

select lives_ok($$insert into public.ai_model_assignments (purpose, provider, model_id) values ('padrao', 'openai', 'gpt-a')$$,
  'escolhe o modelo padrão');
select is((select updated_by from public.ai_model_assignments where purpose = 'padrao'),
  '00000000-0000-0000-0000-0000000000e1'::uuid, 'autor da escolha vem do login');
select is((select actor_id from public.ai_audit_log where action = 'purpose.assigned' order by id desc limit 1),
  '00000000-0000-0000-0000-0000000000e1'::uuid, 'escolha vai para a auditoria com o autor');
select throws_ok($$insert into public.ai_model_assignments (purpose, provider, model_id) values ('inexistente', 'openai', 'gpt-a')$$,
  '23503', null, 'uso precisa estar registrado');
select throws_ok($$insert into public.ai_model_assignments (purpose, provider, model_id, updated_by) values ('padrao', 'openai', 'gpt-a', null)$$,
  '42501', null, 'navegador não escolhe o autor');
reset role;

select public.register_ai_purpose('propostas.resumo', 'Resumo de propostas');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e1","role":"authenticated"}', true);
insert into public.ai_model_assignments (purpose, provider, model_id) values ('propostas.resumo', 'openai', 'gpt-b');
select throws_ok($$update public.ai_models set enabled = false where model_id = 'gpt-b'$$, 'P0001', null,
  'não desabilita modelo em uso');
delete from public.ai_model_assignments where purpose = 'propostas.resumo';
select lives_ok($$update public.ai_models set enabled = false where model_id = 'gpt-b'$$, 'desabilita modelo fora de uso');
select throws_ok($$insert into public.ai_model_assignments (purpose, provider, model_id) values ('propostas.resumo', 'openai', 'gpt-b')$$,
  'P0001', null, 'não escolhe modelo desabilitado');
reset role;

-- Resolução do modelo ------------------------------------------------------------------------------
select is((select model_id || ':' || source from public.ai_model_for('propostas.resumo')), 'gpt-a:padrao',
  'uso sem modelo próprio cai no padrão');
update public.ai_models set enabled = true where model_id = 'gpt-b';
insert into public.ai_model_assignments (purpose, provider, model_id) values ('propostas.resumo', 'openai', 'gpt-b');
select is((select model_id || ':' || source from public.ai_model_for('propostas.resumo')), 'gpt-b:proprio',
  'uso com modelo próprio usa o dele');

-- Equipe e admin: só sabem se há IA ----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e3","role":"authenticated"}', true);
select ok(public.ai_available('propostas.resumo'), 'equipe pergunta se a IA atende um uso');
select is((select count(*)::int from public.ai_models), 0, 'equipe não vê o catálogo');
select throws_ok($$select * from public.ai_model_for('padrao')$$, '42501', null, 'equipe não vê qual modelo responde');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000e2","role":"authenticated"}', true);
delete from public.ai_model_assignments where purpose = 'padrao';
reset role;
select ok(exists (select 1 from public.ai_model_assignments where purpose = 'padrao'), 'admin não mexe nas escolhas');

-- Catálogo atualizado e desconexão -----------------------------------------------------------------
set local role service_role;
select is(public.ai_save_provider('openai', null, '[{"id":"gpt-b"}]'::jsonb, '00000000-0000-0000-0000-0000000000e1'),
  '{padrao}'::text[], 'modelo que sumiu do provedor: avisa os usos que voltaram ao padrão');
select is((select model_id || ':' || source from public.ai_model_for('padrao')), null, 'o padrão ficou sem modelo');
select lives_ok($$select public.ai_disconnect_provider('openai', '00000000-0000-0000-0000-0000000000e1')$$, 'desconecta');
select is(public.ai_provider_key('openai'), null, 'a chave sai do Vault');
reset role;
select is((select count(*)::int from public.ai_models where provider = 'openai'), 0, 'o catálogo do provedor some');

-- Trilha append-only.
set local role service_role;
select throws_ok($$update public.ai_audit_log set action = 'model.enabled'$$, '42501', null, 'auditoria não se altera');
select throws_ok($$delete from public.ai_usage_log$$, '42501', null, 'registro de uso não se apaga');
reset role;

select * from finish();
rollback;
