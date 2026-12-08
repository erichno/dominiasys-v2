-- Central de IA, 2ª rodada: prompts editáveis, preços e custo estimado, orçamento mensal e consumo.
--
-- ai_purposes.default_prompt  prompt de sistema PADRÃO de cada uso (vem da migration da funcionalidade)
-- ai_prompts                  o texto que o superadmin colocou no lugar do padrão (sem linha = usa o padrão)
-- ai_prompt_history           cada versão salva ou volta ao padrão (append-only), para restaurar
-- ai_prices                   preço por 1 milhão de tokens, por prefixo do id do modelo (vence o mais longo)
-- ai_settings                 orçamento mensal (e se bloqueia ao atingir) e cotação do dólar para exibição
-- ai_usage_log + custo        o custo estimado é gravado NA HORA da chamada: mudar o preço não reescreve o passado
--
-- Tudo segue a funcionalidade `ia` (superadmin): o navegador lê por RLS e grava direto o que não é
-- segredo; o gateway de IA (supabase/functions/_shared/ai) lê com a chave de serviço.

-- Prompts ------------------------------------------------------------------------------------------

alter table public.ai_purposes
  add column default_prompt text check (default_prompt is null or char_length(default_prompt) between 1 and 20000);

-- register_ai_purpose ganha o prompt padrão. Registrar de novo sem prompt mantém o que já existia.
drop function public.register_ai_purpose(text, text, text, integer);
create function public.register_ai_purpose(
  p_key text, p_label text, p_hint text default '', p_position integer default 1000,
  p_default_prompt text default null
) returns void language sql security invoker set search_path = '' as $$
  insert into public.ai_purposes (key, label, hint, position, default_prompt)
  values (p_key, p_label, p_hint, p_position, p_default_prompt)
  on conflict (key) do update set label = excluded.label, hint = excluded.hint, position = excluded.position,
    default_prompt = coalesce(excluded.default_prompt, public.ai_purposes.default_prompt);
$$;
revoke execute on function public.register_ai_purpose(text, text, text, integer, text) from public, anon, authenticated;
grant execute on function public.register_ai_purpose(text, text, text, integer, text) to service_role;

select public.register_ai_purpose('padrao', 'Padrão do sistema',
  'Atende todo recurso de IA que não tenha um modelo próprio escolhido', 0,
  'Você é o assistente de IA da Domínia, empresa de consultoria, software sob medida e treinamentos em IA. '
  || 'Responda em português do Brasil, com clareza e objetividade. Não invente fatos, números ou nomes: '
  || 'se faltar informação, diga o que falta. Siga exatamente o formato de resposta pedido.');

create table public.ai_prompts (
  purpose text primary key references public.ai_purposes (key) on delete cascade,
  system_text text not null check (char_length(btrim(system_text)) between 1 and 20000),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

create or replace function public.ai_prompt_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.system_text := btrim(new.system_text);
  new.updated_by := public.ai_actor();
  new.updated_at := now();
  return new;
end;
$$;
create trigger ai_prompts_stamp before insert or update on public.ai_prompts
  for each row execute function public.ai_prompt_stamp();

create table public.ai_prompt_history (
  id bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  purpose text not null,
  actor_id uuid,
  -- 'texto': salvou um texto próprio · 'padrao': voltou ao prompt padrão
  kind text not null check (kind in ('texto', 'padrao')),
  system_text text
);
create index ai_prompt_history_purpose_idx on public.ai_prompt_history (purpose, occurred_at desc);

create or replace function public.ai_prompt_history_log()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.ai_prompt_history (purpose, actor_id, kind) values (old.purpose, public.ai_actor(), 'padrao');
    return old;
  end if;
  if tg_op = 'UPDATE' and old.system_text = new.system_text then
    return new;
  end if;
  insert into public.ai_prompt_history (purpose, actor_id, kind, system_text)
  values (new.purpose, public.ai_actor(), 'texto', new.system_text);
  return new;
end;
$$;
create trigger ai_prompts_history after insert or update or delete on public.ai_prompts
  for each row execute function public.ai_prompt_history_log();

-- Prompt do uso (o próprio, senão o padrão registrado) e o do `padrao`, para quem não tem nenhum.
create or replace function public.ai_prompt_for(p_purpose text)
returns table (own text, fallback text)
language sql stable security definer set search_path = '' as $$
  select
    coalesce((select pr.system_text from public.ai_prompts pr where pr.purpose = p_purpose),
             (select pu.default_prompt from public.ai_purposes pu where pu.key = p_purpose)),
    coalesce((select pr.system_text from public.ai_prompts pr where pr.purpose = 'padrao'),
             (select pu.default_prompt from public.ai_purposes pu where pu.key = 'padrao'));
$$;
revoke execute on function public.ai_prompt_for(text) from public, anon, authenticated;
grant execute on function public.ai_prompt_for(text) to service_role;

-- Preços -------------------------------------------------------------------------------------------
-- As APIs dos provedores listam modelos mas não informam preço: a tabela é mantida aqui, semeada das
-- páginas oficiais e editável. O preço vale por prefixo do id do modelo ('' = todos do provedor).

create table public.ai_prices (
  provider text not null references public.ai_providers (id) on delete cascade,
  model_prefix text not null default '' check (char_length(model_prefix) <= 200),
  input_usd_mtok numeric(12, 4) not null default 0 check (input_usd_mtok >= 0),
  output_usd_mtok numeric(12, 4) not null default 0 check (output_usd_mtok >= 0),
  -- gratuito (ex.: plano de desenvolvedor da NVIDIA): custo zero
  free boolean not null default false,
  note text not null default '' check (char_length(note) <= 200),
  source_url text check (source_url is null or source_url ~ '^https://[^[:space:]]+$'),
  checked_on date not null default current_date,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (provider, model_prefix)
);

create or replace function public.ai_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_by := public.ai_actor();
  new.updated_at := now();
  return new;
end;
$$;
create trigger ai_prices_stamp before insert or update on public.ai_prices
  for each row execute function public.ai_stamp();

-- Preço que vale para um modelo: o do prefixo mais longo. (Espelho na tela: domain/pricing.ts.)
create or replace function public.ai_price_for(p_provider text, p_model text)
returns table (input_usd_mtok numeric, output_usd_mtok numeric, free boolean)
language sql stable security invoker set search_path = '' as $$
  select p.input_usd_mtok, p.output_usd_mtok, p.free
  from public.ai_prices p
  where p.provider = p_provider and starts_with(lower(p_model), lower(p.model_prefix))
  order by char_length(p.model_prefix) desc
  limit 1;
$$;
revoke execute on function public.ai_price_for(text, text) from public, anon;
grant execute on function public.ai_price_for(text, text) to authenticated, service_role;

-- Orçamento ----------------------------------------------------------------------------------------

create table public.ai_settings (
  id boolean primary key default true check (id),
  monthly_budget_usd numeric(12, 2) check (monthly_budget_usd is null or monthly_budget_usd > 0),
  -- ligado: ao atingir o orçamento, as chamadas do mês são recusadas; desligado: só avisa
  budget_block boolean not null default false,
  -- só para exibir valores em reais
  usd_brl numeric(8, 4) not null default 5.50 check (usd_brl > 0),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);
insert into public.ai_settings (id) values (true);
create trigger ai_settings_stamp before update on public.ai_settings
  for each row execute function public.ai_stamp();

-- Uso com custo ------------------------------------------------------------------------------------

alter table public.ai_usage_log
  add column kind text not null default 'texto' check (kind in ('texto', 'transcricao')),
  add column cost_usd numeric(14, 6) check (cost_usd is null or cost_usd >= 0),
  -- tabela: preço da tabela · gratis: modelo gratuito · desconhecido: sem preço cadastrado
  -- sem_estimativa: cobrança que não medimos (ex.: minutos de áudio)
  add column price_source text check (price_source in ('tabela', 'gratis', 'desconhecido', 'sem_estimativa'));
create index ai_usage_log_purpose_idx on public.ai_usage_log (purpose, occurred_at desc);

-- Mês corrente no horário de Brasília.
create or replace function public.ai_month_start()
returns timestamptz language sql stable set search_path = '' as $$
  select date_trunc('month', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo';
$$;
revoke execute on function public.ai_month_start() from public, anon;
grant execute on function public.ai_month_start() to authenticated, service_role;

-- Freio do orçamento, consultado pelo gateway a cada chamada.
create or replace function public.ai_budget_status()
returns table (limit_usd numeric, block boolean, spent_usd numeric)
language sql stable security definer set search_path = '' as $$
  select s.monthly_budget_usd, s.budget_block,
    (select coalesce(sum(u.cost_usd), 0) from public.ai_usage_log u where u.occurred_at >= public.ai_month_start())
  from public.ai_settings s where s.id;
$$;
revoke execute on function public.ai_budget_status() from public, anon, authenticated;
grant execute on function public.ai_budget_status() to service_role;

-- Tudo que a tela de consumo mostra, numa chamada. SECURITY INVOKER: o RLS de ai_usage_log decide.
create or replace function public.ai_usage_report()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare
  tz constant text := 'America/Sao_Paulo';
  local_now timestamp := now() at time zone tz;
  d_today timestamptz := date_trunc('day', local_now) at time zone tz;
  d_week timestamptz := date_trunc('week', local_now) at time zone tz;
  d_month timestamptz := date_trunc('month', local_now) at time zone tz;
  d_prev timestamptz := (date_trunc('month', local_now) - interval '1 month') at time zone tz;
  d_30 timestamptz := (date_trunc('day', local_now) - interval '29 days') at time zone tz;
  days_in_month int := extract(day from date_trunc('month', local_now) + interval '1 month - 1 day');
  day_of_month int := extract(day from local_now);
  report jsonb;
begin
  with u as (
    select * from public.ai_usage_log where occurred_at >= least(d_prev, d_30)
  ),
  bucket(name, since, until_) as (
    values ('today', d_today, null::timestamptz), ('week', d_week, null), ('month', d_month, null),
           ('prev_month', d_prev, d_month), ('last30', d_30, null)
  ),
  totals as (
    select b.name, count(u.id) as calls, count(u.id) filter (where not u.ok) as errors,
      coalesce(sum(u.input_tokens), 0) as input_tokens, coalesce(sum(u.output_tokens), 0) as output_tokens,
      coalesce(sum(u.cost_usd), 0) as cost_usd,
      count(u.id) filter (where u.ok and u.price_source in ('desconhecido', 'sem_estimativa')) as unpriced
    from bucket b left join u on u.occurred_at >= b.since and (b.until_ is null or u.occurred_at < b.until_)
    group by b.name
  ),
  days as (
    select g::date as day from generate_series((d_30 at time zone tz)::date, local_now::date, interval '1 day') g
  ),
  daily as (
    select d.day, count(u.id) as calls, coalesce(sum(u.cost_usd), 0) as cost_usd
    from days d left join u on (u.occurred_at at time zone tz)::date = d.day and u.occurred_at >= d_30
    group by d.day order by d.day
  ),
  by_purpose as (
    select purpose, count(*) as calls, count(*) filter (where not ok) as errors,
      coalesce(sum(input_tokens), 0) as input_tokens, coalesce(sum(output_tokens), 0) as output_tokens,
      coalesce(sum(cost_usd), 0) as cost_usd
    from u where occurred_at >= d_month group by purpose order by sum(cost_usd) desc nulls last, count(*) desc
  ),
  by_model as (
    select provider, model_id, count(*) as calls,
      coalesce(sum(input_tokens), 0) as input_tokens, coalesce(sum(output_tokens), 0) as output_tokens,
      coalesce(sum(cost_usd), 0) as cost_usd,
      bool_or(price_source in ('desconhecido', 'sem_estimativa')) as unpriced
    from u where occurred_at >= d_month group by provider, model_id
    order by sum(cost_usd) desc nulls last, count(*) desc
  )
  select jsonb_build_object(
    'totals', (select jsonb_object_agg(name, to_jsonb(totals) - 'name') from totals),
    'daily', (select coalesce(jsonb_agg(to_jsonb(daily)), '[]') from daily),
    'by_purpose', (select coalesce(jsonb_agg(to_jsonb(by_purpose)), '[]') from by_purpose),
    'by_model', (select coalesce(jsonb_agg(to_jsonb(by_model)), '[]') from by_model),
    'month_projection_usd',
      (select round(cost_usd / greatest(day_of_month, 1) * days_in_month, 4) from totals where name = 'month'),
    'settings', (select jsonb_build_object('monthly_budget_usd', s.monthly_budget_usd,
                   'budget_block', s.budget_block, 'usd_brl', s.usd_brl)
                 from public.ai_settings s where s.id)
  ) into report;
  return report;
end;
$$;
revoke execute on function public.ai_usage_report() from public, anon;
grant execute on function public.ai_usage_report() to authenticated;

-- Auditoria: preços e orçamento entram na trilha ---------------------------------------------------

alter table public.ai_audit_log drop constraint ai_audit_log_action_check;
alter table public.ai_audit_log add constraint ai_audit_log_action_check check (action in (
  'provider.connected', 'provider.models_refreshed', 'provider.disconnected',
  'model.enabled', 'model.disabled', 'purpose.assigned', 'purpose.unassigned',
  'price.saved', 'price.deleted', 'budget.changed'
));

create or replace function public.ai_audit_price()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    insert into public.ai_audit_log (actor_id, action, provider, model_id)
    values (public.ai_actor(), 'price.deleted', old.provider, old.model_prefix);
    return old;
  end if;
  insert into public.ai_audit_log (actor_id, action, provider, model_id, details)
  values (public.ai_actor(), 'price.saved', new.provider, new.model_prefix, jsonb_build_object(
    'input_usd_mtok', new.input_usd_mtok, 'output_usd_mtok', new.output_usd_mtok, 'free', new.free));
  return new;
end;
$$;

create or replace function public.ai_audit_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.ai_audit_log (actor_id, action, details)
  values (public.ai_actor(), 'budget.changed', jsonb_build_object(
    'monthly_budget_usd', new.monthly_budget_usd, 'budget_block', new.budget_block, 'usd_brl', new.usd_brl));
  return new;
end;
$$;
create trigger ai_settings_audit after update on public.ai_settings
  for each row execute function public.ai_audit_settings();

-- Acesso -------------------------------------------------------------------------------------------

alter table public.ai_prompts enable row level security;
alter table public.ai_prompt_history enable row level security;
alter table public.ai_prices enable row level security;
alter table public.ai_settings enable row level security;

create policy "IA: ver prompts" on public.ai_prompts for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: escrever prompt" on public.ai_prompts for insert to authenticated with check (public.has_perm('ia', 2));
create policy "IA: alterar prompt" on public.ai_prompts for update to authenticated
  using (public.has_perm('ia', 2)) with check (public.has_perm('ia', 2));
create policy "IA: voltar ao prompt padrão" on public.ai_prompts for delete to authenticated using (public.has_perm('ia', 2));
create policy "IA: ver histórico de prompts" on public.ai_prompt_history for select to authenticated
  using (public.has_perm('ia', 1));
create policy "IA: ver preços" on public.ai_prices for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: cadastrar preço" on public.ai_prices for insert to authenticated with check (public.has_perm('ia', 2));
create policy "IA: alterar preço" on public.ai_prices for update to authenticated
  using (public.has_perm('ia', 2)) with check (public.has_perm('ia', 2));
create policy "IA: apagar preço" on public.ai_prices for delete to authenticated using (public.has_perm('ia', 2));
create policy "IA: ver orçamento" on public.ai_settings for select to authenticated using (public.has_perm('ia', 1));
create policy "IA: alterar orçamento" on public.ai_settings for update to authenticated
  using (public.has_perm('ia', 2)) with check (public.has_perm('ia', 2));

revoke all on public.ai_prompts, public.ai_prompt_history, public.ai_prices, public.ai_settings
  from anon, authenticated;
grant select on public.ai_prompts, public.ai_prompt_history, public.ai_prices, public.ai_settings to authenticated;
grant insert (purpose, system_text), update (purpose, system_text), delete on public.ai_prompts to authenticated;
grant insert (provider, model_prefix, input_usd_mtok, output_usd_mtok, free, note, source_url, checked_on),
  update (provider, model_prefix, input_usd_mtok, output_usd_mtok, free, note, source_url, checked_on), delete
  on public.ai_prices to authenticated;
grant update (monthly_budget_usd, budget_block, usd_brl) on public.ai_settings to authenticated;

grant select, insert, update, delete on public.ai_prompts, public.ai_prices to service_role;
grant select, update on public.ai_settings to service_role;
revoke all on public.ai_prompt_history from service_role;
grant select, insert on public.ai_prompt_history to service_role;

-- Preços iniciais (USD por 1M de tokens) -----------------------------------------------------------
-- Copiados da tabela do projeto de referência (milenacavichi), que os levantou das páginas oficiais
-- em 05/11/2026. Não trazem cache/lote/contexto longo: o custo é uma ESTIMATIVA para acompanhar, não a
-- fatura. Confira e ajuste na tela de Preços.
insert into public.ai_prices (provider, model_prefix, input_usd_mtok, output_usd_mtok, free, note, source_url, checked_on) values
  ('anthropic', 'claude-fable-5', 10, 50, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-mythos-5', 10, 50, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-opus-5-5', 4, 20, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-opus-5', 5, 25, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-opus-4-1', 15, 75, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-opus-4', 5, 25, false, 'Opus 4.5 a 4.8', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-sonnet-5', 2, 10, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-sonnet-4', 3, 15, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-haiku-5', 0.10, 0.50, false, 'Até 100 mil tokens de prompt', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('anthropic', 'claude-haiku-4-5', 1, 5, false, '', 'https://platform.claude.com/docs/en/about-claude/pricing', '2026-11-05'),
  ('openai', 'gpt-6-astra', 10, 50, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-6.1-sol', 2, 10, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-6.1-terra', 1, 5, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-6-sol', 2, 10, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-6-luna', 0.10, 0.50, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.6-sol', 4, 20, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.6-terra', 2, 12, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.6-luna', 0.20, 1.20, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.5', 5, 30, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.4-mini', 0.75, 4.50, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.4-nano', 0.20, 1.25, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5.4', 2.50, 15, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5-mini', 0.25, 2, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5-nano', 0.05, 0.40, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-5', 1.25, 10, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-4.1-mini', 0.40, 1.60, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-4.1', 2, 8, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-4o-mini', 0.15, 0.60, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('openai', 'gpt-4o', 2.50, 10, false, '', 'https://developers.openai.com/api/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-4-argon', 2, 10, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3.8-flash', 0.75, 3.75, false, 'Promocional até 31/12/2026', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3.6-flash', 0.75, 3.75, false, 'Promocional até 31/12/2026', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3.5-flash-lite', 0.30, 2.50, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3.1-pro', 2, 12, false, 'Até 200 mil tokens', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3.1-flash-lite', 0.25, 1.50, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-3-flash', 0.50, 3, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-2.5-pro', 1.25, 10, false, 'Até 200 mil tokens', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-2.5-flash-lite', 0.10, 0.40, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('gemini', 'gemini-2.5-flash', 0.30, 2.50, false, '', 'https://aistudio.google.com/docs/pricing', '2026-11-05'),
  ('groq', 'openai/gpt-oss-120b', 0.15, 0.60, false, '', 'https://console.groq.com/docs/models', '2026-11-05'),
  ('groq', 'openai/gpt-oss-20b', 0.075, 0.30, false, '', 'https://console.groq.com/docs/models', '2026-11-05'),
  ('groq', 'qwen/qwen3.8-27b', 0.80, 4, false, '', 'https://console.groq.com/docs/models', '2026-11-05'),
  ('nvidia', '', 0, 0, true, 'Plano de desenvolvedor gratuito (com limite de uso). Se contratou NIM pago, cadastre o preço.', 'https://build.nvidia.com', '2026-11-05');

-- Daqui em diante toda mudança de preço vai para a trilha (o seed acima não é obra de ninguém).
create trigger ai_prices_audit after insert or update or delete on public.ai_prices
  for each row execute function public.ai_audit_price();
