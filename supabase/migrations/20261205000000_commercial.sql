-- Comercial: clientes, propostas e contratos.
--
-- clients, client_contacts     cadastro de clientes (empresa ou pessoa) e seus contatos
-- proposals, proposal_items    proposta comercial; cada item pertence a uma linha de negócio da Domínia
--                              (Consulting, Solutions, Academy, Products) e tem um tipo de cobrança
-- contract_templates           modelos de contrato (texto com {{variáveis}})
-- contracts                    contrato (texto já preenchido, congelado), opcionalmente nascido de uma proposta
--
-- Acesso: três funcionalidades — `clientes`, `propostas` e `contratos` (ver = 1, editar = 2), via RLS.
-- Decisões:
--   * nada de comercial é apagado por engano: cliente é arquivado; só proposta em rascunho se exclui;
--     contrato nunca se exclui (cancela-se);
--   * a situação (rascunho → enviada → aprovada…) é regida por gatilhos: transições válidas, carimbos de
--     data feitos pelo servidor, e proposta/contrato fora do rascunho ficam congelados;
--   * número da proposta/contrato e autor vêm do servidor, não do navegador;
--   * uma proposta é salva por inteiro (cabeçalho + itens) numa função só, para não ficar pela metade.

-- Clientes ---------------------------------------------------------------------------------------

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  kind text not null default 'empresa' check (kind in ('empresa', 'pessoa')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  -- CNPJ (14) ou CPF (11), só dígitos; a conferência dos dígitos verificadores é do domínio.
  document text check (document is null or document ~ '^([0-9]{11}|[0-9]{14})$'),
  email text check (email is null or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text check (phone is null or char_length(phone) <= 30),
  website text check (website is null or website ~* '^https?://[^[:space:]]+$'),
  segment text not null default '' check (char_length(segment) <= 80),
  stage text not null default 'lead' check (stage in ('lead', 'ativo', 'inativo')),
  city text not null default '' check (char_length(city) <= 80),
  state text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  notes text not null default '' check (char_length(notes) <= 5000),
  is_archived boolean not null default false,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index clients_document_key on public.clients (document) where document is not null;
create index clients_name_idx on public.clients (lower(name));

create trigger clients_touch before update on public.clients
  for each row execute function public.touch_updated_at();

create table public.client_contacts (
  id uuid primary key default gen_random_uuid(),
  client_id uuid not null references public.clients (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  role text not null default '' check (char_length(role) <= 80),
  email text check (email is null or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  phone text check (phone is null or char_length(phone) <= 30),
  is_primary boolean not null default false,
  created_at timestamptz not null default now()
);

create index client_contacts_client_idx on public.client_contacts (client_id);
create unique index client_contacts_primary_key on public.client_contacts (client_id) where is_primary;

-- Só um contato principal por cliente: marcar um desmarca o anterior.
create or replace function public.client_contacts_single_primary()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_primary then
    update public.client_contacts set is_primary = false
    where client_id = new.client_id and id <> new.id and is_primary;
  end if;
  return new;
end;
$$;

create trigger client_contacts_single_primary before insert or update on public.client_contacts
  for each row execute function public.client_contacts_single_primary();

-- Propostas --------------------------------------------------------------------------------------

create table public.proposals (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  title text not null check (char_length(btrim(title)) between 1 and 140),
  status text not null default 'rascunho' check (status in ('rascunho', 'enviada', 'aprovada', 'recusada')),
  summary text not null default '' check (char_length(summary) <= 5000),
  delivery_notes text not null default '' check (char_length(delivery_notes) <= 1000),
  payment_terms text not null default '' check (char_length(payment_terms) <= 2000),
  valid_until date,
  discount_cents integer not null default 0 check (discount_cents >= 0),
  sent_at timestamptz,
  decided_at timestamptz,
  decision_note text not null default '' check (char_length(decision_note) <= 1000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index proposals_client_idx on public.proposals (client_id);
create index proposals_status_idx on public.proposals (status);

create trigger proposals_touch before update on public.proposals
  for each row execute function public.touch_updated_at();

create table public.proposal_items (
  id uuid primary key default gen_random_uuid(),
  proposal_id uuid not null references public.proposals (id) on delete cascade,
  position integer not null default 0,
  line text not null check (line in ('consulting', 'solutions', 'academy', 'products')),
  billing text not null default 'unico' check (billing in ('unico', 'mensal', 'hora')),
  title text not null check (char_length(btrim(title)) between 1 and 160),
  description text not null default '' check (char_length(description) <= 2000),
  quantity numeric(10, 2) not null default 1 check (quantity > 0),
  unit_cents integer not null default 0 check (unit_cents >= 0)
);

create index proposal_items_proposal_idx on public.proposal_items (proposal_id, position);

-- Transições e congelamento da proposta.
create or replace function public.proposals_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status <> 'rascunho' and
     (new.client_id, new.title, new.summary, new.delivery_notes, new.payment_terms, new.valid_until, new.discount_cents)
       is distinct from
     (old.client_id, old.title, old.summary, old.delivery_notes, old.payment_terms, old.valid_until, old.discount_cents)
  then
    raise exception 'Só propostas em rascunho podem ser editadas. Reabra a proposta para alterar.' using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if (old.status, new.status) not in
       (('rascunho', 'enviada'), ('enviada', 'aprovada'), ('enviada', 'recusada'),
        ('enviada', 'rascunho'), ('recusada', 'rascunho')) then
      raise exception 'Esta mudança de situação da proposta não é permitida.' using errcode = 'P0001';
    end if;
    if new.status = 'enviada' then
      if not exists (select 1 from public.proposal_items where proposal_id = new.id) then
        raise exception 'Inclua ao menos um item antes de enviar a proposta.' using errcode = 'P0001';
      end if;
      new.sent_at := now();
      new.decided_at := null;
    elsif new.status in ('aprovada', 'recusada') then
      new.decided_at := now();
    else
      new.sent_at := null;
      new.decided_at := null;
    end if;
  end if;
  return new;
end;
$$;

create trigger proposals_guard before update on public.proposals
  for each row execute function public.proposals_guard();

-- Itens só mudam com a proposta em rascunho. (Na exclusão em cascata a proposta já não existe: libera.)
create or replace function public.proposal_items_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
begin
  select status into v_status from public.proposals
  where id = coalesce(new.proposal_id, old.proposal_id);
  if v_status is not null and v_status <> 'rascunho' then
    raise exception 'Só propostas em rascunho podem ser editadas. Reabra a proposta para alterar.' using errcode = 'P0001';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger proposal_items_guard before insert or update or delete on public.proposal_items
  for each row execute function public.proposal_items_guard();

-- Salva a proposta inteira (cabeçalho e itens) de uma vez. `p_id` nulo cria. SECURITY INVOKER: as
-- permissões e o RLS valem como se o navegador tivesse escrito direto.
create or replace function public.proposal_save(p_id uuid, p_fields jsonb, p_items jsonb)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  v_id uuid := coalesce(p_id, gen_random_uuid());
begin
  if p_id is null then
    insert into public.proposals (id, client_id, title, summary, delivery_notes, payment_terms, valid_until, discount_cents)
    values (
      v_id, (p_fields ->> 'client_id')::uuid, p_fields ->> 'title', coalesce(p_fields ->> 'summary', ''),
      coalesce(p_fields ->> 'delivery_notes', ''), coalesce(p_fields ->> 'payment_terms', ''),
      nullif(p_fields ->> 'valid_until', '')::date, coalesce((p_fields ->> 'discount_cents')::integer, 0));
  else
    update public.proposals set
      client_id = (p_fields ->> 'client_id')::uuid,
      title = p_fields ->> 'title',
      summary = coalesce(p_fields ->> 'summary', ''),
      delivery_notes = coalesce(p_fields ->> 'delivery_notes', ''),
      payment_terms = coalesce(p_fields ->> 'payment_terms', ''),
      valid_until = nullif(p_fields ->> 'valid_until', '')::date,
      discount_cents = coalesce((p_fields ->> 'discount_cents')::integer, 0)
    where id = p_id;
    if not found then
      raise exception 'Proposta não encontrada ou sem permissão para editá-la.' using errcode = 'P0001';
    end if;
    delete from public.proposal_items where proposal_id = p_id;
  end if;

  insert into public.proposal_items (proposal_id, position, line, billing, title, description, quantity, unit_cents)
  select v_id, (t.idx)::integer, t.item ->> 'line', t.item ->> 'billing', t.item ->> 'title',
         coalesce(t.item ->> 'description', ''), (t.item ->> 'quantity')::numeric, (t.item ->> 'unit_cents')::integer
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t (item, idx);

  return v_id;
end;
$$;

-- Contratos --------------------------------------------------------------------------------------

create table public.contract_templates (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  description text not null default '' check (char_length(description) <= 500),
  body text not null check (char_length(btrim(body)) between 1 and 100000),
  is_active boolean not null default true,
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger contract_templates_touch before update on public.contract_templates
  for each row execute function public.touch_updated_at();

create table public.contracts (
  id uuid primary key default gen_random_uuid(),
  number integer generated always as identity unique,
  client_id uuid not null references public.clients (id) on delete restrict,
  proposal_id uuid references public.proposals (id) on delete set null,
  template_id uuid references public.contract_templates (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 1 and 160),
  body text not null check (char_length(btrim(body)) between 1 and 200000),
  status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'assinado', 'cancelado')),
  value_cents integer not null default 0 check (value_cents >= 0),
  monthly_cents integer not null default 0 check (monthly_cents >= 0),
  starts_on date,
  ends_on date,
  sent_at timestamptz,
  signed_on date,
  signed_by text not null default '' check (char_length(signed_by) <= 120),
  cancel_reason text not null default '' check (char_length(cancel_reason) <= 1000),
  created_by uuid default auth.uid() references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint contracts_period check (starts_on is null or ends_on is null or ends_on >= starts_on)
);

create index contracts_client_idx on public.contracts (client_id);
create index contracts_status_idx on public.contracts (status);
-- Uma proposta gera um contrato vigente por vez (cancelado libera para gerar outro).
create unique index contracts_proposal_key on public.contracts (proposal_id)
  where proposal_id is not null and status <> 'cancelado';

create trigger contracts_touch before update on public.contracts
  for each row execute function public.touch_updated_at();

-- Só proposta aprovada gera contrato, e para o mesmo cliente.
create or replace function public.contracts_check_proposal()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_status text;
  v_client uuid;
begin
  if new.proposal_id is null then
    return new;
  end if;
  select status, client_id into v_status, v_client from public.proposals where id = new.proposal_id;
  if v_status is distinct from 'aprovada' then
    raise exception 'Só uma proposta aprovada gera contrato.' using errcode = 'P0001';
  end if;
  if v_client <> new.client_id then
    raise exception 'O cliente do contrato precisa ser o da proposta.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create trigger contracts_check_proposal before insert on public.contracts
  for each row execute function public.contracts_check_proposal();

-- Transições e congelamento do contrato.
create or replace function public.contracts_guard()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status in ('assinado', 'cancelado') then
    raise exception 'Contrato assinado ou cancelado não pode ser alterado.' using errcode = 'P0001';
  end if;

  if old.status <> 'rascunho' and
     (new.client_id, new.title, new.body, new.value_cents, new.monthly_cents, new.starts_on, new.ends_on)
       is distinct from
     (old.client_id, old.title, old.body, old.value_cents, old.monthly_cents, old.starts_on, old.ends_on)
  then
    raise exception 'Só contratos em rascunho podem ser editados. Reabra o contrato para alterar.' using errcode = 'P0001';
  end if;

  if new.status is distinct from old.status then
    if (old.status, new.status) not in
       (('rascunho', 'enviado'), ('enviado', 'assinado'), ('enviado', 'rascunho'),
        ('rascunho', 'cancelado'), ('enviado', 'cancelado')) then
      raise exception 'Esta mudança de situação do contrato não é permitida.' using errcode = 'P0001';
    end if;
    if new.status = 'enviado' then
      new.sent_at := now();
    elsif new.status = 'rascunho' then
      new.sent_at := null;
    elsif new.status = 'assinado' then
      if btrim(new.signed_by) = '' then
        raise exception 'Informe quem assinou o contrato.' using errcode = 'P0001';
      end if;
      new.signed_on := coalesce(new.signed_on, current_date);
    elsif btrim(new.cancel_reason) = '' then
      raise exception 'Informe o motivo do cancelamento.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create trigger contracts_guard before update on public.contracts
  for each row execute function public.contracts_guard();

-- Leituras entre funcionalidades -----------------------------------------------------------------
-- Cada funcionalidade tem a própria permissão; estas funções devolvem só o necessário a quem precisa
-- (sem abrir as tabelas de outra funcionalidade).

-- Nomes dos clientes para listas e seleção, para quem vê clientes, propostas ou contratos.
create or replace function public.client_options()
returns table (id uuid, name text, is_archived boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.name, c.is_archived
  from public.clients c
  where public.has_perm('clientes', 1) or public.has_perm('propostas', 1) or public.has_perm('contratos', 1)
  order by lower(c.name);
$$;

-- Propostas aprovadas que ainda não têm contrato vigente (para gerar contrato).
create or replace function public.contract_sources()
returns table (id uuid, number integer, title text, client_id uuid, client_name text, decided_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, p.number, p.title, p.client_id, c.name, p.decided_at
  from public.proposals p
  join public.clients c on c.id = p.client_id
  where public.has_perm('contratos', 2)
    and p.status = 'aprovada'
    and not exists (select 1 from public.contracts k where k.proposal_id = p.id and k.status <> 'cancelado')
  order by p.decided_at desc nulls last;
$$;

-- Dados do cliente para preencher as variáveis do contrato (com o contato principal).
create or replace function public.contract_client(p_client uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.has_perm('contratos', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'id', c.id, 'name', c.name, 'kind', c.kind, 'document', c.document, 'email', c.email, 'phone', c.phone,
      'city', c.city, 'state', c.state,
      'contact', (select jsonb_build_object('name', k.name, 'role', k.role, 'email', k.email, 'phone', k.phone)
                  from public.client_contacts k where k.client_id = c.id
                  order by k.is_primary desc, k.created_at limit 1))
    from public.clients c where c.id = p_client);
end;
$$;

-- Tudo de uma proposta aprovada que o contrato precisa: proposta, itens e cliente.
create or replace function public.contract_source(p_proposal uuid)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  v_proposal public.proposals;
begin
  if not public.has_perm('contratos', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v_proposal from public.proposals where id = p_proposal and status = 'aprovada';
  if not found then
    raise exception 'Proposta aprovada não encontrada.' using errcode = 'P0001';
  end if;
  return jsonb_build_object(
    'proposal', jsonb_build_object(
      'id', v_proposal.id, 'number', v_proposal.number, 'title', v_proposal.title, 'summary', v_proposal.summary,
      'delivery_notes', v_proposal.delivery_notes, 'payment_terms', v_proposal.payment_terms,
      'valid_until', v_proposal.valid_until, 'discount_cents', v_proposal.discount_cents),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'line', i.line, 'billing', i.billing, 'title', i.title, 'description', i.description,
        'quantity', i.quantity, 'unit_cents', i.unit_cents) order by i.position)
      from public.proposal_items i where i.proposal_id = v_proposal.id), '[]'::jsonb),
    'client', public.contract_client(v_proposal.client_id));
end;
$$;

-- Permissões -------------------------------------------------------------------------------------

-- Admin edita; a equipe vê clientes e propostas (contratos ficam com quem for liberado pelo superadmin).
select public.register_feature('clientes', 'Clientes', 'Cadastro de empresas, pessoas e contatos', 40, 2, 1, false);
select public.register_feature('propostas', 'Propostas', 'Propostas comerciais por linha de negócio', 50, 2, 1, false);
select public.register_feature('contratos', 'Contratos', 'Modelos de contrato e contratos dos clientes', 60, 2, 0, false);

alter table public.clients enable row level security;
alter table public.client_contacts enable row level security;
alter table public.proposals enable row level security;
alter table public.proposal_items enable row level security;
alter table public.contract_templates enable row level security;
alter table public.contracts enable row level security;

grant select on
  public.clients, public.client_contacts, public.proposals, public.proposal_items,
  public.contract_templates, public.contracts
  to authenticated;

-- Privilégios mínimos: número, autor e carimbos de data ficam fora dos grants (são do servidor).
grant insert (id, kind, name, document, email, phone, website, segment, stage, city, state, notes)
  on public.clients to authenticated;
grant update (kind, name, document, email, phone, website, segment, stage, city, state, notes, is_archived)
  on public.clients to authenticated;

grant insert (id, client_id, name, role, email, phone, is_primary) on public.client_contacts to authenticated;
grant update (name, role, email, phone, is_primary) on public.client_contacts to authenticated;
grant delete on public.client_contacts to authenticated;

grant insert (id, client_id, title, summary, delivery_notes, payment_terms, valid_until, discount_cents)
  on public.proposals to authenticated;
grant update (client_id, title, summary, delivery_notes, payment_terms, valid_until, discount_cents, status, decision_note)
  on public.proposals to authenticated;
grant delete on public.proposals to authenticated;

grant insert (id, proposal_id, position, line, billing, title, description, quantity, unit_cents)
  on public.proposal_items to authenticated;
grant update (position, line, billing, title, description, quantity, unit_cents) on public.proposal_items to authenticated;
grant delete on public.proposal_items to authenticated;

grant insert (id, name, description, body, is_active) on public.contract_templates to authenticated;
grant update (name, description, body, is_active) on public.contract_templates to authenticated;
grant delete on public.contract_templates to authenticated;

grant insert (id, client_id, proposal_id, template_id, title, body, value_cents, monthly_cents, starts_on, ends_on)
  on public.contracts to authenticated;
grant update (client_id, title, body, value_cents, monthly_cents, starts_on, ends_on, status, signed_on, signed_by, cancel_reason)
  on public.contracts to authenticated;

grant all on
  public.clients, public.client_contacts, public.proposals, public.proposal_items,
  public.contract_templates, public.contracts
  to service_role;

create policy "Clientes: ver" on public.clients for select to authenticated using (public.has_perm('clientes', 1));
create policy "Clientes: criar" on public.clients for insert to authenticated with check (public.has_perm('clientes', 2));
create policy "Clientes: editar" on public.clients for update to authenticated
  using (public.has_perm('clientes', 2)) with check (public.has_perm('clientes', 2));

create policy "Contatos: ver" on public.client_contacts for select to authenticated using (public.has_perm('clientes', 1));
create policy "Contatos: criar" on public.client_contacts for insert to authenticated with check (public.has_perm('clientes', 2));
create policy "Contatos: editar" on public.client_contacts for update to authenticated
  using (public.has_perm('clientes', 2)) with check (public.has_perm('clientes', 2));
create policy "Contatos: excluir" on public.client_contacts for delete to authenticated using (public.has_perm('clientes', 2));

create policy "Propostas: ver" on public.proposals for select to authenticated using (public.has_perm('propostas', 1));
create policy "Propostas: criar" on public.proposals for insert to authenticated with check (public.has_perm('propostas', 2));
create policy "Propostas: editar" on public.proposals for update to authenticated
  using (public.has_perm('propostas', 2)) with check (public.has_perm('propostas', 2));
-- Só rascunho se exclui: o que já foi enviado ou decidido fica no histórico.
create policy "Propostas: excluir rascunho" on public.proposals for delete to authenticated
  using (public.has_perm('propostas', 2) and status = 'rascunho');

create policy "Itens: ver" on public.proposal_items for select to authenticated using (public.has_perm('propostas', 1));
create policy "Itens: criar" on public.proposal_items for insert to authenticated with check (public.has_perm('propostas', 2));
create policy "Itens: editar" on public.proposal_items for update to authenticated
  using (public.has_perm('propostas', 2)) with check (public.has_perm('propostas', 2));
create policy "Itens: excluir" on public.proposal_items for delete to authenticated using (public.has_perm('propostas', 2));

create policy "Modelos: ver" on public.contract_templates for select to authenticated using (public.has_perm('contratos', 1));
create policy "Modelos: criar" on public.contract_templates for insert to authenticated with check (public.has_perm('contratos', 2));
create policy "Modelos: editar" on public.contract_templates for update to authenticated
  using (public.has_perm('contratos', 2)) with check (public.has_perm('contratos', 2));
create policy "Modelos: excluir" on public.contract_templates for delete to authenticated using (public.has_perm('contratos', 2));

create policy "Contratos: ver" on public.contracts for select to authenticated using (public.has_perm('contratos', 1));
create policy "Contratos: criar" on public.contracts for insert to authenticated with check (public.has_perm('contratos', 2));
create policy "Contratos: editar" on public.contracts for update to authenticated
  using (public.has_perm('contratos', 2)) with check (public.has_perm('contratos', 2));
-- (contrato não se exclui: cancela-se)

-- Funções: gatilhos rodam como o dono; ao navegador vão só as de leitura e o salvamento da proposta.
revoke execute on function
  public.client_contacts_single_primary(), public.proposals_guard(), public.proposal_items_guard(),
  public.contracts_check_proposal(), public.contracts_guard(),
  public.proposal_save(uuid, jsonb, jsonb), public.client_options(), public.contract_sources(),
  public.contract_client(uuid), public.contract_source(uuid)
from public, anon, authenticated;
grant execute on function
  public.proposal_save(uuid, jsonb, jsonb), public.client_options(), public.contract_sources(),
  public.contract_client(uuid), public.contract_source(uuid)
to authenticated;
