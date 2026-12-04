-- Testes do controle de acesso no banco (pgTAP): npm run db:test
begin;
select plan(24);

-- Independe de dados existentes: limpa dentro da transação (revertida no rollback).
set local session_replication_role = replica; -- sem gatilhos (inclusive o do último superadmin)
delete from public.profiles; -- (em modo replica o cascade de FK também fica desligado)
delete from auth.users;
set local session_replication_role = origin;

-- Cenário: 1 superadmin, 1 admin, 1 staff, 1 staff com ajuste individual, 1 staff desativado.
insert into auth.users (id, email, raw_user_meta_data, aud, role) values
  ('00000000-0000-0000-0000-0000000000a1', 'super@test.local', '{"name":"Super"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a2', 'admin@test.local', '{"name":"Admin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a3', 'staff@test.local', '{"name":"Staff"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a4', 'ajustado@test.local', '{"name":"Ajustado","role":"superadmin"}', 'authenticated', 'authenticated'),
  ('00000000-0000-0000-0000-0000000000a5', 'inativo@test.local', '{"name":"Inativo"}', 'authenticated', 'authenticated');

-- Trigger de criação: perfil nasce como staff, MESMO que os metadados peçam superadmin.
select is((select role from public.profiles where id = '00000000-0000-0000-0000-0000000000a4'), 'staff',
  'metadados do usuário não concedem papel');
select is((select email from public.profiles where id = '00000000-0000-0000-0000-0000000000a1'), 'super@test.local',
  'perfil copia o e-mail do Auth');

update public.profiles set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000a1';
update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a2';
update public.profiles set permissions = '{"consulting":"view","usuarios":"edit","configuracoes":"edit"}'
  where id = '00000000-0000-0000-0000-0000000000a4';
update public.profiles set active = false, role = 'admin' where id = '00000000-0000-0000-0000-0000000000a5';

-- Níveis efetivos (função administrativa, chamada como dono) -------------------------------
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a1', 'solutions'), 2, 'superadmin edita tudo');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a1', 'configuracoes'), 2, 'superadmin acessa configurações');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a2', 'solutions'), 2, 'admin herda o padrão (editar)');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a2', 'usuarios'), 0, 'admin não gerencia usuários por padrão');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a3', 'solutions'), 0, 'staff começa sem acesso');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a4', 'consulting'), 1, 'ajuste individual: ver');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a4', 'usuarios'), 2, 'ajuste individual: editar');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a4', 'configuracoes'), 0,
  'ajuste individual não abre funcionalidade exclusiva do superadmin');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a5', 'solutions'), 0, 'conta desativada perde tudo');
select is(public.perm_level_of('00000000-0000-0000-0000-0000000000a2', 'inexistente'), 0, 'funcionalidade não cadastrada nega');
select is(public.perm_level_of(gen_random_uuid(), 'solutions'), 0, 'perfil inexistente nega');

-- Papel de cada chamada (RLS) -----------------------------------------------------------------
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a3","role":"authenticated"}', true);

select is((select count(*)::int from public.profiles), 1, 'staff vê só o próprio perfil');
select is(public.has_perm('solutions', 1), false, 'has_perm usa o usuário logado');
select is((select public.my_permissions() ->> 'role'), 'staff', 'my_permissions devolve o papel');
select is(jsonb_array_length(public.my_permissions() -> 'features'), 10, 'my_permissions devolve as 10 funcionalidades');

-- O navegador não consegue se promover nem mexer nas permissões.
select throws_ok($$update public.profiles set role = 'superadmin' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '42501', null, 'staff não altera o próprio papel');
select throws_ok($$update public.profiles set permissions = '{"usuarios":"edit"}' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  '42501', null, 'staff não altera as próprias permissões');
select lives_ok($$update public.profiles set full_name = 'Novo Nome' where id = '00000000-0000-0000-0000-0000000000a3'$$,
  'staff altera o próprio nome');
select throws_ok($$select public.perm_level_of('00000000-0000-0000-0000-0000000000a1', 'usuarios')$$,
  '42501', null, 'perm_level_of é restrita à chave de serviço');
select throws_ok($$insert into public.access_audit_log (action) values ('user.created')$$,
  '42501', null, 'navegador não escreve na auditoria');

-- Quem vê "Usuários" lista todos os perfis.
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a4","role":"authenticated"}', true);
select is((select count(*)::int from public.profiles), 5, 'quem tem "usuarios" (ver+) lista todos os perfis');

reset role;

-- Último superadmin -----------------------------------------------------------------------------
select throws_ok($$update public.profiles set role = 'admin' where id = '00000000-0000-0000-0000-0000000000a1'$$,
  'P0001', 'É preciso manter pelo menos um superadmin.', 'não rebaixa o último superadmin');

select * from finish();
rollback;
