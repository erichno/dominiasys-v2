-- Registro único de funcionalidades + permissões por funcionalidade.
--
-- Níveis: 0 = sem acesso, 1 = ver, 2 = editar.
-- Padrão por papel (colunas de public.features) + ajuste por pessoa (profiles.permissions):
--   superadmin → tudo (fixo; nada o reduz, exceto conta desativada)
--   admin      → nível `admin_level` de cada funcionalidade
--   staff      → nível `staff_level` de cada funcionalidade
--
-- COMO CRIAR UMA FUNCIONALIDADE: na migration dela, `select public.register_feature(...)`.
-- É aditivo e idempotente. NUNCA reescreva as funções abaixo para "incluir" uma chave nova —
-- no projeto de referência isso apagou permissões de outras features (ver docs/arquitetura.md).
-- `npm run check:features` bloqueia essa reescrita.
--
-- A regra de acesso vive AQUI, no banco: o front só espelha para montar menu e rotas.

create table public.features (
  key text primary key check (key ~ '^[a-z][a-z_]*$'),
  label text not null check (char_length(label) between 1 and 80),
  hint text not null default '',
  position integer not null default 1000,
  admin_level smallint not null default 2 check (admin_level between 0 and 2),
  staff_level smallint not null default 0 check (staff_level between 0 and 2),
  -- Só o superadmin acessa, mesmo com ajuste individual (ex.: Configurações).
  superadmin_only boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger features_touch before update on public.features
  for each row execute function public.touch_updated_at();

alter table public.features enable row level security;
-- Rótulos e padrões não são segredo: o painel os lê. Só migrations e a chave de serviço escrevem.
create policy "Funcionalidades: ver" on public.features for select to authenticated using (true);
grant select on public.features to authenticated;
grant all on public.features to service_role;

create or replace function public.register_feature(
  p_key text, p_label text, p_hint text default '', p_position integer default 1000,
  p_admin_level integer default 2, p_staff_level integer default 0, p_superadmin_only boolean default false
) returns void language sql security invoker set search_path = '' as $$
  insert into public.features (key, label, hint, position, admin_level, staff_level, superadmin_only)
  values (p_key, p_label, p_hint, p_position, p_admin_level, p_staff_level, p_superadmin_only)
  on conflict (key) do update set label = excluded.label, hint = excluded.hint, position = excluded.position,
    admin_level = excluded.admin_level, staff_level = excluded.staff_level,
    superadmin_only = excluded.superadmin_only;
$$;
revoke execute on function public.register_feature(text, text, text, integer, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.register_feature(text, text, text, integer, integer, integer, boolean)
  to service_role;

-- Funcionalidades do núcleo (as de negócio se registram nas próprias migrations).
select public.register_feature('usuarios', 'Usuários e permissões', 'Criar equipe e definir acessos', 10, 0, 0, false);
select public.register_feature('configuracoes', 'Configurações', 'Ajustes do sistema (exclusivo do superadmin)', 20, 0, 0, true);

-- Cálculo do nível ---------------------------------------------------------------------------

-- Padrão de um papel numa funcionalidade. Chave não cadastrada = 0 (nega por padrão).
create or replace function public.role_default(p_role text, p_feature text)
returns integer language sql stable security definer set search_path = '' as $$
  select case
    when p_role = 'superadmin' then 2
    when p_role = 'admin' then coalesce((select f.admin_level::integer from public.features f where f.key = p_feature), 0)
    when p_role = 'staff' then coalesce((select f.staff_level::integer from public.features f where f.key = p_feature), 0)
    else 0
  end;
$$;

-- Nível efetivo de um perfil. Única regra de verdade: RLS, Edge Functions e menu partem dela.
create or replace function public.perm_level_of(p_profile uuid, p_feature text)
returns integer language sql stable security definer set search_path = '' as $$
  select coalesce((
    select case
      when not p.active then 0
      when p.role = 'superadmin' then 2
      when exists (select 1 from public.features f where f.key = p_feature and f.superadmin_only) then 0
      when p.permissions ? p_feature then
        case p.permissions ->> p_feature when 'edit' then 2 when 'view' then 1 else 0 end
      else public.role_default(p.role, p_feature)
    end
    from public.profiles p where p.id = p_profile
  ), 0);
$$;

create or replace function public.perm_level(p_feature text)
returns integer language sql stable security definer set search_path = '' as $$
  select public.perm_level_of((select auth.uid()), p_feature);
$$;

create or replace function public.has_perm(p_feature text, p_level integer)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.perm_level(p_feature) >= p_level;
$$;

-- O painel monta menu, rotas e a tela de permissões com isto.
create or replace function public.my_permissions()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'role', (select p.role from public.profiles p where p.id = (select auth.uid())),
    'active', coalesce((select p.active from public.profiles p where p.id = (select auth.uid())), false),
    'perms', (select coalesce(jsonb_object_agg(f.key, public.perm_level(f.key)), '{}'::jsonb) from public.features f),
    'features', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'key', f.key, 'label', f.label, 'hint', f.hint, 'position', f.position, 'superadmin_only', f.superadmin_only
      ) order by f.position, f.key), '[]'::jsonb) from public.features f
    )
  );
$$;

-- Padrões de cada papel (a tela de usuários mostra o que é herdado).
create or replace function public.role_defaults()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_object_agg(r, (select jsonb_object_agg(f.key, public.role_default(r, f.key)) from public.features f))
  from unnest(array['superadmin', 'admin', 'staff']) r;
$$;

-- Revoga de forma explícita (não confia em privilégios padrão do projeto) e concede só o necessário.
revoke execute on function
  public.role_default(text, text), public.perm_level_of(uuid, text), public.perm_level(text),
  public.has_perm(text, integer), public.my_permissions(), public.role_defaults()
from public, anon, authenticated;
grant execute on function
  public.role_default(text, text), public.perm_level(text), public.has_perm(text, integer),
  public.my_permissions(), public.role_defaults()
to authenticated;
-- perm_level_of aceita QUALQUER perfil: só a chave de serviço (Edge Functions) pode chamar.
grant execute on function public.perm_level_of(uuid, text) to service_role;

-- Perfis: o próprio, ou todos para quem vê "Usuários e permissões".
drop policy "Perfil: ver o próprio" on public.profiles;
create policy "Perfil: ver" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or public.has_perm('usuarios', 1));
