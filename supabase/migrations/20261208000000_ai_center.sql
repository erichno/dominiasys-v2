-- Central de IA: provedores (chaves), catálogo de modelos e o modelo de cada uso.
--
-- ai_providers            provedores suportados (Anthropic, OpenAI, Gemini, Groq, Nvidia) e se estão conectados
-- (Vault)                 a CHAVE de cada provedor fica cifrada no Supabase Vault (nome `ai_provider:<id>`);
--                         só funções da chave de serviço a leem — o navegador recebe os 4 últimos caracteres
-- ai_models               modelos que a chave de cada provedor libera (buscados na API do provedor);
--                         o superadmin habilita/desabilita quais o sistema pode usar
-- ai_purposes             "usos" da IA no sistema (ex.: padrao, propostas.resumo). Cada funcionalidade que usa
--                         IA registra o seu uso com public.register_ai_purpose() — como register_feature()
-- ai_model_assignments    qual modelo atende cada uso. Uso sem modelo próprio cai no `padrao`
-- ai_audit_log            quem conectou, desconectou, habilitou ou trocou modelos (append-only)
-- ai_usage_log            cada chamada à IA (uso, modelo, tokens, tempo, erro)
--
-- O resto da aplicação NUNCA escolhe provedor nem modelo: as Edge Functions pedem ao gateway
-- (supabase/functions/_shared/ai) uma resposta para um USO, e quem decide o modelo é public.ai_model_for().
--
-- Acesso: funcionalidade `ia` (exclusiva do superadmin). O navegador lê por RLS e só escreve o que não
-- envolve segredo (habilitar modelo, escolher modelo do uso). Chave e catálogo passam pela Edge Function
-- `ai-settings`, que valida a chave no provedor antes de guardar.

select public.register_feature('ia', 'Central de IA', 'Chaves dos provedores e modelos de IA usados no sistema', 15, 0, 0, true);

-- Provedores ---------------------------------------------------------------------------------------

create table public.ai_providers (
  id text primary key check (id ~ '^[a-z][a-z0-9_]*$'),
  label text not null check (char_length(label) between 1 and 60),
  position integer not null default 1000,
  connected_at timestamptz,
  -- 4 últimos caracteres da chave, para a pessoa reconhecer qual está cadastrada.
  secret_hint text check (secret_hint is null or char_length(secret_hint) <= 4),
  models_fetched_at timestamptz,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  check ((connected_at is null) = (secret_hint is null))
);

-- Provedor novo = uma linha aqui + o adaptador em supabase/functions/_shared/ai/providers.
insert into public.ai_providers (id, label, position) values
  ('anthropic', 'Anthropic', 10),
  ('openai', 'OpenAI', 20),
  ('gemini', 'Google Gemini', 30),
  ('groq', 'Groq', 40),
  ('nvidia', 'NVIDIA', 50);

-- Modelos ------------------------------------------------------------------------------------------

create table public.ai_models (
  provider text not null references public.ai_providers (id) on delete cascade,
  model_id text not null check (char_length(model_id) between 1 and 200),
  label text not null check (char_length(label) between 1 and 200),
  enabled boolean not null default true,
  discovered_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (provider, model_id)
);

create trigger ai_models_touch before update on public.ai_models
  for each row execute function public.touch_updated_at();

-- Usos ---------------------------------------------------------------------------------------------

create table public.ai_purposes (
  key text primary key check (key ~ '^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$' and char_length(key) <= 80),
  label text not null check (char_length(label) between 1 and 80),
  hint text not null default '' check (char_length(hint) <= 200),
  position integer not null default 1000,
  created_at timestamptz not null default now()
);

-- Aditivo e idempotente, como register_feature(): a migration da funcionalidade que usa IA chama isto.
create or replace function public.register_ai_purpose(
  p_key text, p_label text, p_hint text default '', p_position integer default 1000
) returns void language sql security invoker set search_path = '' as $$
  insert into public.ai_purposes (key, label, hint, position)
  values (p_key, p_label, p_hint, p_position)
  on conflict (key) do update set label = excluded.label, hint = excluded.hint, position = excluded.position;
$$;
revoke execute on function public.register_ai_purpose(text, text, text, integer) from public, anon, authenticated;
grant execute on function public.register_ai_purpose(text, text, text, integer) to service_role;

select public.register_ai_purpose('padrao', 'Padrão do sistema',
  'Atende todo recurso de IA que não tenha um modelo próprio escolhido', 0);

-- Modelo de cada uso -------------------------------------------------------------------------------

create table public.ai_model_assignments (
  purpose text primary key references public.ai_purposes (key) on delete cascade,
  provider text not null,
  model_id text not null,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  -- Modelo que some do catálogo (chave trocada, provedor desconectado) leva junto a escolha: o uso
  -- volta ao padrão em vez de apontar para um modelo que não existe mais.
  foreign key (provider, model_id) references public.ai_models (provider, model_id) on delete cascade
);

-- Quem fez a mudança: o login (navegador) ou o ator informado pela Edge Function (chave de serviço).
create or replace function public.ai_actor()
returns uuid language sql stable set search_path = '' as $$
  select coalesce((select auth.uid()), nullif(current_setting('app.ai_actor', true), '')::uuid);
$$;
revoke execute on function public.ai_actor() from public, anon;
grant execute on function public.ai_actor() to authenticated, service_role;

create or replace function public.ai_assignment_guard()
returns trigger language plpgsql set search_path = '' as $$
begin
  if not exists (
    select 1 from public.ai_models m
    where m.provider = new.provider and m.model_id = new.model_id and m.enabled
  ) then
    raise exception 'Este modelo está desabilitado. Habilite-o no catálogo antes de usá-lo.';
  end if;
  new.updated_by := public.ai_actor();
  new.updated_at := now();
  return new;
end;
$$;

create trigger ai_model_assignments_guard before insert or update on public.ai_model_assignments
  for each row execute function public.ai_assignment_guard();

-- Desabilitar um modelo em uso deixaria o uso sem resposta: recusa e diz onde ele está.
create or replace function public.ai_model_disable_guard()
returns trigger language plpgsql set search_path = '' as $$
declare
  in_use text;
begin
  if old.enabled and not new.enabled then
    select string_agg(p.label, ', ' order by p.position, p.key) into in_use
    from public.ai_model_assignments a join public.ai_purposes p on p.key = a.purpose
    where a.provider = new.provider and a.model_id = new.model_id;
    if in_use is not null then
      raise exception 'Este modelo está em uso em: %. Escolha outro modelo para esses usos antes de desabilitá-lo.', in_use;
    end if;
  end if;
  return new;
end;
$$;

create trigger ai_models_disable_guard before update of enabled on public.ai_models
  for each row execute function public.ai_model_disable_guard();

-- Auditoria ----------------------------------------------------------------------------------------
-- Append-only: ninguém (nem a chave de serviço) altera ou apaga linhas.

create table public.ai_audit_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id uuid,
  action text not null check (action in (
    'provider.connected', 'provider.models_refreshed', 'provider.disconnected',
    'model.enabled', 'model.disabled', 'purpose.assigned', 'purpose.unassigned'
  )),
  provider text,
  model_id text,
  purpose text,
  details jsonb not null default '{}'::jsonb
);
create index ai_audit_log_occurred_at_idx on public.ai_audit_log (occurred_at desc);

create or replace function public.ai_audit_assignment()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.ai_audit_log (actor_id, action, provider, model_id, purpose)
    values (public.ai_actor(), 'purpose.unassigned', old.provider, old.model_id, old.purpose);
    return old;
  end if;
  if tg_op = 'UPDATE' and old.provider = new.provider and old.model_id = new.model_id then
    return new;
  end if;
  insert into public.ai_audit_log (actor_id, action, provider, model_id, purpose)
  values (public.ai_actor(), 'purpose.assigned', new.provider, new.model_id, new.purpose);
  return new;
end;
$$;

create trigger ai_model_assignments_audit after insert or update or delete on public.ai_model_assignments
  for each row execute function public.ai_audit_assignment();

create or replace function public.ai_audit_model()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.enabled is distinct from new.enabled then
    insert into public.ai_audit_log (actor_id, action, provider, model_id)
    values (public.ai_actor(), case when new.enabled then 'model.enabled' else 'model.disabled' end,
            new.provider, new.model_id);
  end if;
  return new;
end;
$$;

create trigger ai_models_audit after update of enabled on public.ai_models
  for each row execute function public.ai_audit_model();

-- Uso ----------------------------------------------------------------------------------------------

create table public.ai_usage_log (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  purpose text not null,
  provider text not null,
  model_id text not null,
  ok boolean not null,
  duration_ms integer check (duration_ms is null or duration_ms >= 0),
  input_tokens integer check (input_tokens is null or input_tokens >= 0),
  output_tokens integer check (output_tokens is null or output_tokens >= 0),
  actor_id uuid,
  error text check (error is null or char_length(error) <= 300)
);
create index ai_usage_log_occurred_at_idx on public.ai_usage_log (occurred_at desc);

-- Resolução do modelo: A REGRA ÚNICA ---------------------------------------------------------------
-- O modelo próprio do uso, se habilitado e com o provedor conectado; senão o do `padrao`; senão nenhum.
-- (src/features/ai-center/domain/resolution.ts espelha esta regra só para mostrar na tela.)

create or replace function public.ai_model_for(p_purpose text)
returns table (provider text, model_id text, source text)
language sql stable security definer set search_path = '' as $$
  select a.provider, a.model_id, case when a.purpose = 'padrao' then 'padrao' else 'proprio' end
  from public.ai_model_assignments a
  join public.ai_models m on m.provider = a.provider and m.model_id = a.model_id and m.enabled
  join public.ai_providers p on p.id = a.provider and p.connected_at is not null
  where a.purpose in (p_purpose, 'padrao')
  order by (a.purpose = 'padrao')
  limit 1;
$$;
revoke execute on function public.ai_model_for(text) from public, anon, authenticated;
grant execute on function public.ai_model_for(text) to service_role;

-- Qualquer pessoa ativa do painel pode perguntar se a IA atende um uso (para mostrar ou esconder um
-- botão de "gerar com IA"), sem ver provedor, modelo ou chave.
create or replace function public.ai_available(p_purpose text default 'padrao')
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles pr where pr.id = (select auth.uid()) and pr.active)
     and exists (select 1 from public.ai_model_for(p_purpose));
$$;
revoke execute on function public.ai_available(text) from public, anon;
grant execute on function public.ai_available(text) to authenticated, service_role;

-- Resumo de uso dos últimos 30 dias, por uso (a tela de modelos mostra junto da escolha).
create or replace function public.ai_usage_summary()
returns table (purpose text, calls bigint, errors bigint, input_tokens bigint, output_tokens bigint)
language sql stable security invoker set search_path = '' as $$
  select u.purpose, count(*), count(*) filter (where not u.ok),
         coalesce(sum(u.input_tokens), 0), coalesce(sum(u.output_tokens), 0)
  from public.ai_usage_log u
  where u.occurred_at >= now() - interval '30 days'
  group by u.purpose;
$$;
revoke execute on function public.ai_usage_summary() from public, anon;
grant execute on function public.ai_usage_summary() to authenticated;

-- Chave e catálogo (só a chave de serviço) ---------------------------------------------------------

-- Grava a chave (cifrada no Vault) e sincroniza o catálogo numa transação. Modelos que sumiram do
-- provedor saem do catálogo (e as escolhas que apontavam para eles voltam ao padrão); os que já
-- existiam mantêm o "habilitado". Devolve os usos que perderam o modelo, para avisar quem conectou.
create or replace function public.ai_save_provider(
  p_provider text, p_secret text, p_models jsonb, p_actor uuid
) returns text[] language plpgsql security definer set search_path = '' as $$
declare
  secret_name constant text := 'ai_provider:' || p_provider;
  existing uuid;
  dropped text[];
begin
  if not exists (select 1 from public.ai_providers where id = p_provider) then
    raise exception 'Provedor desconhecido: %', p_provider;
  end if;
  if jsonb_typeof(p_models) <> 'array' or jsonb_array_length(p_models) = 0 then
    raise exception 'O provedor não liberou nenhum modelo de texto para esta chave.';
  end if;
  perform set_config('app.ai_actor', coalesce(p_actor::text, ''), true);

  if p_secret is not null then
    select id into existing from vault.secrets where name = secret_name;
    if existing is null then
      perform vault.create_secret(p_secret, secret_name, 'Chave de API da Central de IA');
    else
      perform vault.update_secret(existing, p_secret);
    end if;
    update public.ai_providers set connected_at = now(), secret_hint = right(p_secret, 4)
      where id = p_provider;
  elsif not exists (select 1 from public.ai_providers where id = p_provider and connected_at is not null) then
    raise exception 'Este provedor ainda não tem chave. Cadastre a chave primeiro.';
  end if;

  select coalesce(array_agg(distinct a.purpose order by a.purpose), '{}') into dropped
  from public.ai_model_assignments a
  where a.provider = p_provider
    and not exists (select 1 from jsonb_array_elements(p_models) m where m ->> 'id' = a.model_id);

  delete from public.ai_models am
  where am.provider = p_provider
    and not exists (select 1 from jsonb_array_elements(p_models) m where m ->> 'id' = am.model_id);

  insert into public.ai_models (provider, model_id, label)
  select p_provider, m ->> 'id', coalesce(nullif(m ->> 'label', ''), m ->> 'id')
  from jsonb_array_elements(p_models) m
  where coalesce(m ->> 'id', '') <> ''
  on conflict (provider, model_id) do update set label = excluded.label;

  update public.ai_providers set models_fetched_at = now(), updated_by = p_actor, updated_at = now()
    where id = p_provider;

  insert into public.ai_audit_log (actor_id, action, provider, details)
  values (p_actor, case when p_secret is null then 'provider.models_refreshed' else 'provider.connected' end,
          p_provider, jsonb_build_object('models', jsonb_array_length(p_models), 'dropped', to_jsonb(dropped)));
  return dropped;
end;
$$;

create or replace function public.ai_disconnect_provider(p_provider text, p_actor uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('app.ai_actor', coalesce(p_actor::text, ''), true);
  delete from vault.secrets where name = 'ai_provider:' || p_provider;
  delete from public.ai_models where provider = p_provider;
  update public.ai_providers set connected_at = null, secret_hint = null, models_fetched_at = null,
    updated_by = p_actor, updated_at = now()
    where id = p_provider;
  insert into public.ai_audit_log (actor_id, action, provider) values (p_actor, 'provider.disconnected', p_provider);
end;
$$;

-- A chave em claro: só para o gateway de IA (Edge Functions), nunca para o navegador.
create or replace function public.ai_provider_key(p_provider text)
returns text language sql stable security definer set search_path = '' as $$
  select s.decrypted_secret from vault.decrypted_secrets s where s.name = 'ai_provider:' || p_provider;
$$;

revoke execute on function
  public.ai_save_provider(text, text, jsonb, uuid), public.ai_disconnect_provider(text, uuid),
  public.ai_provider_key(text)
from public, anon, authenticated;
grant execute on function
  public.ai_save_provider(text, text, jsonb, uuid), public.ai_disconnect_provider(text, uuid),
  public.ai_provider_key(text)
to service_role;

-- Acesso -------------------------------------------------------------------------------------------

alter table public.ai_providers enable row level security;
alter table public.ai_models enable row level security;
alter table public.ai_purposes enable row level security;
alter table public.ai_model_assignments enable row level security;
alter table public.ai_audit_log enable row level security;
alter table public.ai_usage_log enable row level security;

create policy "IA: ver provedores" on public.ai_providers for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: ver modelos" on public.ai_models for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: habilitar modelos" on public.ai_models for update to authenticated
  using (public.has_perm('ia', 2)) with check (public.has_perm('ia', 2));
create policy "IA: ver usos" on public.ai_purposes for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: ver escolhas" on public.ai_model_assignments for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: escolher modelo" on public.ai_model_assignments for insert to authenticated with check (public.has_perm('ia', 2));
create policy "IA: trocar modelo" on public.ai_model_assignments for update to authenticated
  using (public.has_perm('ia', 2)) with check (public.has_perm('ia', 2));
create policy "IA: voltar ao padrão" on public.ai_model_assignments for delete to authenticated using (public.has_perm('ia', 2));
create policy "IA: ver auditoria" on public.ai_audit_log for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: ver uso" on public.ai_usage_log for select to authenticated using (public.has_perm('ia', 1));

revoke all on public.ai_providers, public.ai_models, public.ai_purposes, public.ai_model_assignments,
  public.ai_audit_log, public.ai_usage_log from anon, authenticated;

grant select on public.ai_providers, public.ai_models, public.ai_purposes, public.ai_model_assignments,
  public.ai_audit_log, public.ai_usage_log to authenticated;
-- Do navegador só se muda o que não é segredo: habilitar modelo e escolher o modelo de um uso.
grant update (enabled) on public.ai_models to authenticated;
grant insert (purpose, provider, model_id), update (purpose, provider, model_id), delete
  on public.ai_model_assignments to authenticated;

grant select, insert, update, delete on public.ai_providers, public.ai_models, public.ai_purposes,
  public.ai_model_assignments to service_role;
-- Trilhas append-only: nem a chave de serviço altera ou apaga (revoga o que o Supabase concede por padrão).
revoke all on public.ai_audit_log, public.ai_usage_log from service_role;
grant select, insert on public.ai_audit_log, public.ai_usage_log to service_role;
