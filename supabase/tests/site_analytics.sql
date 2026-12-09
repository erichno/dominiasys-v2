-- Testes de Acessos (pgTAP): npm run db:test
begin;
select plan(31);

set local session_replication_role = replica;
delete from public.site_visits;
delete from public.client_intakes;
delete from public.profiles;
delete from auth.users;
set local session_replication_role = origin;

insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000f1', 'admin@test.local', '{"name":"Ada Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f2', 'colega@test.local', '{"name":"Cleo Colega"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f3', 'leitor@test.local', '{"name":"Leo Leitor"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000f4', 'convidado@test.local', '{"name":"Gabi Convidada"}', 'authenticated', 'authenticated');
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000f1';
update public.profiles set permissions = '{"acessos":"view"}' where id = '00000000-0000-0000-0000-0000000000f3';
update public.profiles set role = 'collaborator', permissions = '{}' where id = '00000000-0000-0000-0000-0000000000f4';

-- Visitante (anon) grava; só o formato certo entra --------------------------------------------------------------
set local role anon;

select lives_ok($$select public.track_site_visit(
  '{"visitor":"visitante0001","session":"sessao000001","path":"/","referrer":"Google.com","utm_source":"Instagram<b>",
    "utm_medium":"social","utm_campaign":"lancamento","device":"mobile","browser":"Chrome","os":"Android","language":"pt-BR"}'::jsonb)$$,
  'visitante registra uma visita');
select lives_ok($$select public.track_site_visit(
  '{"visitor":"visitante0001","session":"sessao000001","path":"/login","utm_source":"Instagram<b>","device":"holograma"}'::jsonb)$$,
  'segunda página da mesma sessão');
select lives_ok($$select public.track_site_visit(
  '{"visitor":"visitante0002","session":"sessao000002","path":"/","browser":"<script>x</script>"}'::jsonb)$$,
  'outro visitante, sem origem');
select lives_ok($$select public.track_site_visit('{"visitor":"curto","session":"sessao000003","path":"/"}'::jsonb)$$,
  'identificador fora do formato: aceita em silêncio');
select lives_ok($$select public.track_site_visit('{"visitor":"visitante0003","session":"sessao000003","path":"/painel?token=segredo"}'::jsonb)$$,
  'caminho com parâmetro: aceita em silêncio');
select lives_ok($$select public.track_site_visit('"texto"'::jsonb)$$, 'JSON que não é objeto: aceita em silêncio');
select lives_ok($$select public.track_site_visit(null)$$, 'nulo: aceita em silêncio');
select lives_ok($$select public.track_site_visit(jsonb_build_object('visitor','visitante0004','session','sessao000004','path','/','x',repeat('a',2000)))$$,
  'carga grande demais: aceita em silêncio');

select throws_ok($$select count(*) from public.site_visits$$, '42501', null, 'visitante não lê as visitas');
select throws_ok($$insert into public.site_visits (visitor_id, session_id, path) values ('visitante0009', 'sessao000009', '/')$$,
  '42501', null, 'visitante não escreve direto na tabela');
select throws_ok($$select public.site_access_report(current_date, current_date)$$, '42501', null,
  'visitante não lê o relatório');

reset role;
select is((select count(*)::int from public.site_visits), 3, 'só as três visitas válidas foram gravadas');
select is((select referrer_host from public.site_visits where path = '/' and visitor_id = 'visitante0001'), 'google.com',
  'origem em minúsculas');
select is((select utm_source from public.site_visits where visitor_id = 'visitante0001' and path = '/'), 'instagramb',
  'marca de campanha é limpa de caracteres estranhos');
select is((select device from public.site_visits where path = '/login'), 'desktop', 'aparelho desconhecido vira computador');
select is((select browser from public.site_visits where visitor_id = 'visitante0002'), 'scriptxscript',
  'navegador é limpo de caracteres estranhos');

-- Freio por visitante: 120 visitas por hora --------------------------------------------------------------------
insert into public.site_visits (visitor_id, session_id, path)
  select 'insistente001', 'sessao000010', '/' from generate_series(1, 120);
set local role anon;
select public.track_site_visit('{"visitor":"insistente001","session":"sessao000010","path":"/"}'::jsonb);
reset role;
select is((select count(*)::int from public.site_visits where visitor_id = 'insistente001'), 120,
  'passou de 120 visitas na hora: descarta');
delete from public.site_visits where visitor_id = 'insistente001';

-- Relatório: só quem tem permissão em "acessos" --------------------------------------------------------------------
insert into public.client_intakes (source, kind, name, email, message) values
  ('site', 'pessoa', 'Ana', 'ana@exemplo.com', 'Quero conversar.'),
  ('ficha', 'pessoa', 'Beto', 'beto@exemplo.com', '');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f2","role":"authenticated"}', true);
select throws_ok($$select public.site_access_report(current_date, current_date)$$, '42501', null,
  'colega sem a permissão não lê');
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f4","role":"authenticated"}', true);
select throws_ok($$select public.site_access_report(current_date, current_date)$$, '42501', null,
  'convidado de quadro não lê');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f3","role":"authenticated"}', true);
select lives_ok($$select public.site_access_report(current_date - 6, current_date)$$, 'quem recebeu "ver acessos" lê');

select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000f1","role":"authenticated"}', true);
create temp table rep as select public.site_access_report(current_date - 6, current_date) as r;
grant all on rep to authenticated;
select is((select (r->'current'->>'views')::int from rep), 3, 'relatório: visualizações do período');
select is((select (r->'current'->>'visitors')::int from rep), 2, 'relatório: visitantes diferentes');
select is((select (r->'current'->>'sessions')::int from rep), 2, 'relatório: sessões');
select is((select (r->'current'->>'bounced')::int from rep), 1, 'relatório: uma sessão abriu só uma página');
select is((select (r->'current'->>'contacts')::int from rep), 1, 'relatório: conta só o contato vindo do site (não a ficha)');
select is((select jsonb_array_length(r->'daily') from rep), 7, 'relatório: um ponto por dia, mesmo sem visita');
select is((select (r->'live')::int from rep), 2, 'relatório: dois visitantes nos últimos 5 minutos');
select is((select (e->>'sessions')::int from rep, jsonb_array_elements(r->'sources') e where e->>'key' = 'instagramb'), 1,
  'relatório: a origem declarada na campanha vira uma origem, contada por sessão');
select is((select count(*)::int from rep, jsonb_array_elements(r->'sources')), 2, 'relatório: duas origens (campanha e direto)');

select throws_ok($$select public.site_access_report(current_date, current_date - 1)$$, 'P0001', 'Escolha um período de até 1 ano.',
  'período invertido é recusado');
select throws_ok($$select public.site_access_report(current_date - 400, current_date)$$, 'P0001', 'Escolha um período de até 1 ano.',
  'período acima de 1 ano é recusado');

select * from finish();
rollback;
