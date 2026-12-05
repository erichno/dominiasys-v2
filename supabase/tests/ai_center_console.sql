-- Testes da Central de IA (prompts, preços, orçamento e consumo) no banco (pgTAP): npm run db:test
begin;
select plan(30);

set local session_replication_role = replica;
-- Banco local pode ter uso de testes manuais: as contas abaixo partem do zero (tudo volta no rollback).
delete from public.ai_usage_log;
delete from public.ai_prompts;
delete from public.profiles;
delete from auth.users;
update public.ai_prices set updated_by = null;
update public.ai_settings set updated_by = null, monthly_budget_usd = null, budget_block = false;
set local session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'super@test.local', '{"name":"Super"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f2', 'staff@test.local', '{"name":"Staff"}', 'authenticated', 'authenticated');
update public.profiles set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000f1';

-- Prompts ------------------------------------------------------------------------------------------
select public.register_ai_purpose('propostas.resumo', 'Resumo de propostas', '', 10, 'Resuma a proposta.');
select public.register_ai_purpose('propostas.resumo', 'Resumo de propostas');
select is((select default_prompt from public.ai_purposes where key = 'propostas.resumo'), 'Resuma a proposta.',
  'registrar de novo sem prompt mantém o padrão');
select public.register_ai_purpose('contratos.revisao', 'Revisão de contratos');

set local role service_role;
select is((select own from public.ai_prompt_for('propostas.resumo')), 'Resuma a proposta.', 'sem texto próprio, vale o padrão do uso');
select is((select own from public.ai_prompt_for('contratos.revisao')), null, 'uso sem prompt algum');
select matches((select fallback from public.ai_prompt_for('contratos.revisao')), '^Você é o assistente', 'e o do padrão fica de reserva');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select lives_ok($$insert into public.ai_prompts (purpose, system_text) values ('propostas.resumo', '  Resuma em 3 tópicos.  ')$$,
  'superadmin escreve um prompt próprio');
select is((select system_text from public.ai_prompts where purpose = 'propostas.resumo'), 'Resuma em 3 tópicos.',
  'texto sem espaços sobrando');
select is((select updated_by from public.ai_prompts where purpose = 'propostas.resumo'),
  '00000000-0000-0000-0000-0000000000f1'::uuid, 'autor vem do login');
select throws_ok($$insert into public.ai_prompts (purpose, system_text) values ('contratos.revisao', '   ')$$,
  '23514', null, 'prompt vazio é recusado');
update public.ai_prompts set system_text = 'Resuma em 5 tópicos.' where purpose = 'propostas.resumo';
delete from public.ai_prompts where purpose = 'propostas.resumo';
select is((select string_agg(kind, ',' order by id) from public.ai_prompt_history where purpose = 'propostas.resumo'),
  'texto,texto,padrao', 'cada versão e a volta ao padrão ficam no histórico');
select is((select count(*)::int from public.ai_prompt_history where actor_id = '00000000-0000-0000-0000-0000000000f1'), 3,
  'histórico com o autor');
reset role;

set local role service_role;
select is((select own from public.ai_prompt_for('propostas.resumo')), 'Resuma a proposta.', 'voltou ao padrão');
select throws_ok($$delete from public.ai_prompt_history$$, '42501', null, 'histórico de prompts não se apaga');
reset role;

-- Preços -------------------------------------------------------------------------------------------
set local role service_role;
select is((select input_usd_mtok from public.ai_price_for('anthropic', 'claude-opus-4-1-20250805')), 15.0000::numeric,
  'vence o prefixo mais longo');
select is((select input_usd_mtok from public.ai_price_for('anthropic', 'claude-opus-4-6')), 5.0000::numeric,
  'prefixo mais curto quando o longo não casa');
select ok((select free from public.ai_price_for('nvidia', 'meta/llama-4')), 'prefixo vazio vale para todo o provedor');
select is((select count(*)::int from public.ai_price_for('openai', 'modelo-sem-preco')), 0, 'sem preço: nenhuma linha');
-- O seed roda sem autor; mudanças pela tela sempre têm autor.
select is((select count(*)::int from public.ai_audit_log where action = 'price.saved' and actor_id is null), 0,
  'o seed não suja a trilha');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select lives_ok($$insert into public.ai_prices (provider, model_prefix, input_usd_mtok, output_usd_mtok) values ('openai', 'gpt-x', 1, 2)$$,
  'superadmin cadastra preço');
select throws_ok($$insert into public.ai_prices (provider, model_prefix, input_usd_mtok) values ('openai', 'gpt-y', -1)$$,
  '23514', null, 'preço negativo é recusado');
select is((select actor_id from public.ai_audit_log where action = 'price.saved' order by id desc limit 1),
  '00000000-0000-0000-0000-0000000000f1'::uuid, 'preço vai para a trilha com o autor');

-- Orçamento e relatório ----------------------------------------------------------------------------
select lives_ok($$update public.ai_settings set monthly_budget_usd = 10, budget_block = true$$, 'define o orçamento');
select throws_ok($$update public.ai_settings set monthly_budget_usd = 0$$, '23514', null, 'orçamento precisa ser positivo');
reset role;

insert into public.ai_usage_log (purpose, provider, model_id, ok, input_tokens, output_tokens, cost_usd, price_source)
values ('padrao', 'openai', 'gpt-x', true, 1000, 500, 4, 'tabela'),
       ('padrao', 'openai', 'gpt-x', false, null, null, null, null),
       ('padrao', 'openai', 'gpt-x', true, 10, 10, 7, 'tabela'),
       ('padrao', 'openai', 'gpt-x', true, 10, 10, 99, 'tabela');
update public.ai_usage_log set occurred_at = public.ai_month_start() - interval '1 day' where cost_usd = 99;

set local role service_role;
select is((select spent_usd from public.ai_budget_status()), 11::numeric, 'gasto do mês ignora o mês passado');
select ok((select block from public.ai_budget_status()), 'bloqueio ligado');
reset role;

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
select is((public.ai_usage_report() -> 'totals' -> 'month' ->> 'calls')::int, 3, 'relatório: chamadas do mês');
select is((public.ai_usage_report() -> 'settings' ->> 'monthly_budget_usd')::numeric, 10::numeric, 'relatório traz o orçamento');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select is((public.ai_usage_report() -> 'totals' -> 'month' ->> 'calls')::int, 0, 'equipe não vê o consumo');
select is((select count(*)::int from public.ai_prompts), 0, 'equipe não vê prompts');
reset role;

-- Usos do assistente de modelos (migration 20261210000000): vêm registrados, com o prompt padrão.
select is((select count(*)::int from public.ai_purposes
  where key in ('contratos.modelo', 'propostas.modelo') and char_length(default_prompt) > 500), 2,
  'importar PDF como modelo: contratos.modelo e propostas.modelo vêm com prompt padrão');
select matches((select default_prompt from public.ai_purposes where key = 'propostas.modelo'), 'NÃO entra no modelo',
  'o prompt de proposta diz o que o sistema já monta');

select * from finish();
rollback;
