-- Perfis dos usuários do painel.
-- Cada usuário do Supabase Auth ganha, automaticamente, uma linha aqui (sempre como "staff").
--
-- Princípio de toda a base: MENOR PRIVILÉGIO.
--   * objetos criados por migrations não recebem privilégio algum de anon/authenticated;
--     cada migration concede explicitamente só o que precisa;
--   * perfil e permissões só mudam pela chave de serviço (Edge Function `users` / script
--     `user:superadmin`) — o navegador consegue editar apenas o próprio nome.

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
-- Funções nascem com EXECUTE para PUBLIC (padrão do Postgres): só a forma SEM "in schema" remove isso.
alter default privileges revoke execute on functions from public;
alter default privileges in schema public revoke execute on functions from anon, authenticated;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text check (full_name is null or char_length(full_name) between 1 and 120),
  email text,
  -- Papel do perfil: define os padrões de acesso (ver public.features). Novo papel = nova migration.
  role text not null default 'staff' check (role in ('superadmin', 'admin', 'staff')),
  -- Ajustes por pessoa sobre o padrão do papel: { "<feature>": "none" | "view" | "edit" }.
  permissions jsonb not null default '{}'::jsonb check (jsonb_typeof(permissions) = 'object'),
  -- Conta desativada perde TODA permissão na hora (não espera o token expirar).
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index profiles_email_key on public.profiles (lower(email));

create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;

-- Só a chave de serviço escreve; o navegador lê o próprio perfil e altera apenas o próprio nome.
grant select, insert, update, delete on public.profiles to service_role;
grant select on public.profiles to authenticated;
grant update (full_name) on public.profiles to authenticated;

create policy "Perfil: ver o próprio" on public.profiles
  for select to authenticated using (id = (select auth.uid()));

create policy "Perfil: editar o próprio nome" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Novo usuário do Auth → perfil. O papel NUNCA vem dos metadados do usuário (editáveis por ele).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, email)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'name', 120), ''), new.email);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Mantém o e-mail do perfil igual ao do Auth.
create or replace function public.sync_profile_email()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function public.sync_profile_email();

-- Rede de segurança no banco: nunca sobra a empresa sem superadmin (a Edge Function também checa,
-- mas esta regra vale para qualquer caminho — script, SQL manual, exclusão do usuário no Auth).
create or replace function public.protect_last_superadmin()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  if old.role = 'superadmin' and (tg_op = 'DELETE' or new.role <> 'superadmin') then
    perform pg_advisory_xact_lock(hashtext('dominia.last_superadmin'));
    if not exists (select 1 from public.profiles where role = 'superadmin' and id <> old.id) then
      raise exception 'É preciso manter pelo menos um superadmin.' using errcode = 'P0001';
    end if;
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end;
$$;

create trigger profiles_protect_last_superadmin
  before update of role or delete on public.profiles
  for each row execute function public.protect_last_superadmin();
