-- Acessos: quantas pessoas visitam o site público (página principal, login, ficha cadastral), de onde vêm, em que
-- aparelho e quantas viram contato. Medição própria, sem cookies de terceiros e sem guardar IP:
--   * o navegador manda um identificador ALEATÓRIO (visitante) e outro da visita (sessão), sem dados pessoais;
--   * `anon` nunca lê nem escreve na tabela: só a função `track_site_visit` (security definer) grava,
--     descartando em silêncio o que vier fora do formato;
--   * quem lê é a equipe com permissão em "acessos", pela função `site_access_report` (agregados, nunca linhas).
-- Dias contados no horário de Brasília.

-- Só leitura (a tela não altera nada): admin nasce com acesso completo, para não ver o aviso de "só visualizar";
-- a equipe ganha "ver" pelas permissões de cada pessoa.
select public.register_feature('acessos', 'Acessos', 'Visitas ao site, origem, aparelhos e contatos gerados', 35, 2, 0, false);

-- 1) Tabela ---------------------------------------------------------------------------------------------------
create table public.site_visits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  visitor_id text not null check (visitor_id ~ '^[A-Za-z0-9_-]{8,40}$'),
  session_id text not null check (session_id ~ '^[A-Za-z0-9_-]{8,40}$'),
  path text not null check (path ~ '^/[a-z0-9/_-]{0,80}$'),
  referrer_host text not null default '' check (char_length(referrer_host) <= 100),
  utm_source text not null default '' check (char_length(utm_source) <= 60),
  utm_medium text not null default '' check (char_length(utm_medium) <= 60),
  utm_campaign text not null default '' check (char_length(utm_campaign) <= 60),
  device text not null default 'desktop' check (device in ('desktop', 'mobile', 'tablet')),
  browser text not null default 'Outro' check (char_length(browser) <= 30),
  os text not null default 'Outro' check (char_length(os) <= 30),
  language text not null default '' check (char_length(language) <= 10)
);
create index site_visits_created_idx on public.site_visits (created_at desc);
create index site_visits_visitor_idx on public.site_visits (visitor_id, created_at);

alter table public.site_visits enable row level security;
revoke all on public.site_visits from public, anon, authenticated;
grant all on public.site_visits to service_role;

-- 2) Gravação pública ----------------------------------------------------------------------------------------
-- Nunca levanta erro: a medição não pode atrapalhar a página. Formato inválido ou excesso = descarta.
create or replace function public.track_site_visit(p jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_visitor text;
  v_session text;
  v_path text;
  v_device text;
begin
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 1500 then
    return;
  end if;
  v_visitor := coalesce(p->>'visitor', '');
  v_session := coalesce(p->>'session', '');
  v_path := coalesce(p->>'path', '');
  if v_visitor !~ '^[A-Za-z0-9_-]{8,40}$' or v_session !~ '^[A-Za-z0-9_-]{8,40}$'
     or v_path !~ '^/[a-z0-9/_-]{0,80}$' then
    return;
  end if;
  -- Freios: um visitante não passa de 120 visitas por hora e o site todo, de 30 mil.
  if (select count(*) from public.site_visits where visitor_id = v_visitor and created_at > now() - interval '1 hour') >= 120
     or (select count(*) from public.site_visits where created_at > now() - interval '1 hour') >= 30000 then
    return;
  end if;
  v_device := coalesce(p->>'device', '');
  if v_device not in ('desktop', 'mobile', 'tablet') then
    v_device := 'desktop';
  end if;

  insert into public.site_visits (visitor_id, session_id, path, referrer_host, utm_source, utm_medium,
                                  utm_campaign, device, browser, os, language)
  values (
    v_visitor, v_session, v_path,
    case when lower(coalesce(p->>'referrer', '')) ~ '^[a-z0-9.-]{1,100}$' then lower(p->>'referrer') else '' end,
    left(regexp_replace(lower(coalesce(p->>'utm_source', '')), '[^a-z0-9 ._+-]', '', 'g'), 60),
    left(regexp_replace(lower(coalesce(p->>'utm_medium', '')), '[^a-z0-9 ._+-]', '', 'g'), 60),
    left(regexp_replace(lower(coalesce(p->>'utm_campaign', '')), '[^a-z0-9 ._+-]', '', 'g'), 60),
    v_device,
    coalesce(nullif(left(regexp_replace(coalesce(p->>'browser', ''), '[^A-Za-z0-9 ._+-]', '', 'g'), 30), ''), 'Outro'),
    coalesce(nullif(left(regexp_replace(coalesce(p->>'os', ''), '[^A-Za-z0-9 ._+-]', '', 'g'), 30), ''), 'Outro'),
    left(regexp_replace(lower(coalesce(p->>'language', '')), '[^a-z-]', '', 'g'), 10));
end;
$$;

revoke execute on function public.track_site_visit(jsonb) from public;
grant execute on function public.track_site_visit(jsonb) to anon, authenticated;

-- 3) Totais de um período (uso interno do relatório) ----------------------------------------------------------
create or replace function public.site_access_totals(p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = '' as $$
  with v as (
    select visitor_id, session_id from public.site_visits where created_at >= p_from and created_at < p_to
  ), per_session as (
    select session_id, count(*) as n from v group by session_id
  ), visitors as (
    select distinct visitor_id from v
  )
  select jsonb_build_object(
    'views', (select count(*) from v),
    'visitors', (select count(*) from visitors),
    'sessions', (select count(*) from per_session),
    'bounced', (select count(*) from per_session where n = 1),
    'new_visitors', (
      select count(*) from visitors x
      where not exists (
        select 1 from public.site_visits s where s.visitor_id = x.visitor_id and s.created_at < p_from)),
    'contacts', (
      select count(*) from public.client_intakes i
      where i.source = 'site' and i.submitted_at >= p_from and i.submitted_at < p_to)
  );
$$;
revoke execute on function public.site_access_totals(timestamptz, timestamptz) from public, anon, authenticated;

-- 4) Relatório ------------------------------------------------------------------------------------------------
-- p_from e p_to são dias (inclusive) no horário de Brasília. Compara com o período anterior de mesmo tamanho.
create or replace function public.site_access_report(p_from date, p_to date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  tz constant text := 'America/Sao_Paulo';
  v_days integer;
  v_from timestamptz;
  v_to timestamptz;
  v_prev_from timestamptz;
  v_result jsonb;
begin
  if not public.has_perm('acessos', 1) then
    raise exception 'Sem permissão para ver os acessos.' using errcode = '42501';
  end if;
  if p_from is null or p_to is null or p_to < p_from or p_to - p_from > 365 then
    raise exception 'Escolha um período de até 1 ano.' using errcode = 'P0001';
  end if;
  v_days := p_to - p_from + 1;
  v_from := p_from::timestamp at time zone tz;
  v_to := (p_to + 1)::timestamp at time zone tz;
  v_prev_from := (p_from - v_days)::timestamp at time zone tz;

  with src as (
    select *,
      case when utm_source <> '' then utm_source when referrer_host <> '' then referrer_host else 'direto' end as source
    from public.site_visits where created_at >= v_from and created_at < v_to
  )
  select jsonb_build_object(
    'from', p_from::text,
    'to', p_to::text,
    'current', public.site_access_totals(v_from, v_to),
    'previous', public.site_access_totals(v_prev_from, v_from),
    'live', (select count(distinct visitor_id) from public.site_visits where created_at > now() - interval '5 minutes'),
    'daily', (
      select coalesce(jsonb_agg(jsonb_build_object(
          'day', d::date::text, 'views', coalesce(v.views, 0), 'visitors', coalesce(v.visitors, 0),
          'contacts', coalesce(c.contacts, 0)) order by d), '[]'::jsonb)
      from generate_series(p_from::timestamp, p_to::timestamp, interval '1 day') d
      left join (
        select (created_at at time zone tz)::date as day, count(*) as views, count(distinct visitor_id) as visitors
        from src group by 1) v on v.day = d::date
      left join (
        select (submitted_at at time zone tz)::date as day, count(*) as contacts
        from public.client_intakes
        where source = 'site' and submitted_at >= v_from and submitted_at < v_to group by 1) c on c.day = d::date),
    'pages', (
      select coalesce(jsonb_agg(x order by (x->>'views')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', path, 'views', count(*), 'visitors', count(distinct visitor_id)) as x
        from src group by path order by count(*) desc limit 10) t),
    'sources', (
      select coalesce(jsonb_agg(x order by (x->>'sessions')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', source, 'sessions', count(distinct session_id),
                                  'visitors', count(distinct visitor_id)) as x
        from src group by source order by count(distinct session_id) desc limit 8) t),
    'campaigns', (
      select coalesce(jsonb_agg(x order by (x->>'sessions')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', utm_campaign, 'sessions', count(distinct session_id),
                                  'visitors', count(distinct visitor_id)) as x
        from src where utm_campaign <> '' group by utm_campaign order by count(distinct session_id) desc limit 8) t),
    'devices', (
      select coalesce(jsonb_agg(x order by (x->>'visitors')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', device, 'visitors', count(distinct visitor_id)) as x
        from src group by device) t),
    'browsers', (
      select coalesce(jsonb_agg(x order by (x->>'visitors')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', browser, 'visitors', count(distinct visitor_id)) as x
        from src group by browser order by count(distinct visitor_id) desc limit 6) t),
    'systems', (
      select coalesce(jsonb_agg(x order by (x->>'visitors')::int desc), '[]'::jsonb) from (
        select jsonb_build_object('key', os, 'visitors', count(distinct visitor_id)) as x
        from src group by os order by count(distinct visitor_id) desc limit 6) t),
    'heat', (
      select coalesce(jsonb_agg(jsonb_build_object('dow', dow, 'hour', hour, 'views', n)), '[]'::jsonb) from (
        select extract(isodow from created_at at time zone tz)::int as dow,
               extract(hour from created_at at time zone tz)::int as hour, count(*) as n
        from src group by 1, 2) t)
  ) into v_result;
  return v_result;
end;
$$;

revoke execute on function public.site_access_report(date, date) from public, anon;
grant execute on function public.site_access_report(date, date) to authenticated;
