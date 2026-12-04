-- Ficha cadastral pública: o cliente abre um link SEM login, preenche os dados (CNPJ, endereço, representante
-- legal) e a ficha cai numa fila; a equipe revisa e converte em cliente (ou descarta).
--
-- Única porta pública de ESCRITA do sistema, por isso muito apertada:
--   * a tabela não dá nenhum acesso a `anon` — só a função `submit_client_intake` (security definer) escreve;
--   * não existe leitura pública: quem envia não vê nada, nem o que enviou;
--   * limites de tamanho por campo e do envio inteiro; campo-armadilha (honeypot) descarta robôs em silêncio;
--   * freio global: no máximo 60 envios por hora e 500 fichas pendentes (sem IP no banco, o freio é geral);
--   * a fila só é lida e tratada por quem pode editar clientes (`clientes` = 2).

create table public.client_intakes (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'pendente' check (status in ('pendente', 'convertida', 'descartada')),
  kind text not null default 'empresa' check (kind in ('empresa', 'pessoa')),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  document text not null default '' check (document = '' or document ~ '^([0-9]{11}|[0-9]{14})$'),
  email text not null default '' check (char_length(email) <= 160),
  phone text not null default '' check (char_length(phone) <= 30),
  address_street text not null default '' check (char_length(address_street) <= 120),
  address_number text not null default '' check (char_length(address_number) <= 20),
  address_complement text not null default '' check (char_length(address_complement) <= 80),
  address_district text not null default '' check (char_length(address_district) <= 80),
  zip text not null default '' check (zip = '' or zip ~ '^[0-9]{8}$'),
  city text not null default '' check (char_length(city) <= 80),
  state text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  rep_name text not null default '' check (char_length(rep_name) <= 120),
  rep_document text not null default '' check (rep_document = '' or rep_document ~ '^[0-9]{11}$'),
  rep_role text not null default '' check (char_length(rep_role) <= 80),
  contact_name text not null default '' check (char_length(contact_name) <= 120),
  contact_role text not null default '' check (char_length(contact_role) <= 80),
  contact_email text not null default '' check (char_length(contact_email) <= 160),
  contact_phone text not null default '' check (char_length(contact_phone) <= 30),
  message text not null default '' check (char_length(message) <= 2000),
  submitted_at timestamptz not null default now(),
  client_id uuid references public.clients (id) on delete set null,
  reviewed_by uuid references public.profiles (id) on delete set null,
  reviewed_at timestamptz,
  discard_reason text not null default '' check (char_length(discard_reason) <= 1000)
);

create index client_intakes_status_idx on public.client_intakes (status, submitted_at desc);

alter table public.client_intakes enable row level security;

-- Só leitura para a equipe; tratar (converter/descartar) é pelas funções abaixo.
grant select on public.client_intakes to authenticated;
grant all on public.client_intakes to service_role;
create policy "Fichas: ver" on public.client_intakes for select to authenticated using (public.has_perm('clientes', 2));

-- Texto de um campo do envio: aparado, com tamanho máximo (acima disso o envio é recusado).
create or replace function public.intake_text(p jsonb, p_key text, p_max integer)
returns text language plpgsql immutable set search_path = '' as $$
declare
  v text := btrim(coalesce(p ->> p_key, ''));
begin
  if char_length(v) > p_max then
    raise exception 'Algum campo ficou longo demais. Confira os dados e tente de novo.' using errcode = 'P0001';
  end if;
  return v;
end;
$$;

-- Envio público da ficha. `p_website` é o campo-armadilha: pessoas não veem nem preenchem; se vier
-- preenchido, é robô e a ficha é descartada sem avisar.
create or replace function public.submit_client_intake(p jsonb, p_website text default '')
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_kind text;
  v_name text;
  v_document text;
  v_email text;
  v_zip text;
  v_state text;
  v_rep_document text;
begin
  if btrim(coalesce(p_website, '')) <> '' then
    return;
  end if;
  if p is null or jsonb_typeof(p) <> 'object' or octet_length(p::text) > 10000 then
    raise exception 'Não foi possível enviar a ficha. Confira os dados e tente de novo.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.client_intakes where submitted_at > now() - interval '1 hour') >= 60
     or (select count(*) from public.client_intakes where status = 'pendente') >= 500 then
    raise exception 'Muitos envios no momento. Tente novamente mais tarde ou fale com a Domínia.' using errcode = 'P0001';
  end if;

  v_kind := public.intake_text(p, 'kind', 10);
  if v_kind not in ('empresa', 'pessoa') then v_kind := 'empresa'; end if;
  v_name := public.intake_text(p, 'name', 120);
  if v_name = '' then
    raise exception 'Informe o nome ou a razão social.' using errcode = 'P0001';
  end if;
  v_document := regexp_replace(public.intake_text(p, 'document', 30), '[^0-9]', '', 'g');
  if v_document !~ '^([0-9]{11}|[0-9]{14})$' then
    raise exception 'Informe o CNPJ (14 números) ou o CPF (11 números).' using errcode = 'P0001';
  end if;
  v_email := lower(public.intake_text(p, 'email', 160));
  if v_email !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Informe um e-mail válido.' using errcode = 'P0001';
  end if;
  v_zip := regexp_replace(public.intake_text(p, 'zip', 12), '[^0-9]', '', 'g');
  if v_zip <> '' and v_zip !~ '^[0-9]{8}$' then
    raise exception 'CEP inválido (8 números).' using errcode = 'P0001';
  end if;
  v_state := upper(public.intake_text(p, 'state', 2));
  if v_state <> '' and v_state !~ '^[A-Z]{2}$' then
    raise exception 'UF inválida (ex.: SP).' using errcode = 'P0001';
  end if;
  v_rep_document := regexp_replace(public.intake_text(p, 'rep_document', 20), '[^0-9]', '', 'g');
  if v_rep_document <> '' and v_rep_document !~ '^[0-9]{11}$' then
    raise exception 'CPF do representante inválido (11 números).' using errcode = 'P0001';
  end if;

  insert into public.client_intakes (
    kind, name, document, email, phone,
    address_street, address_number, address_complement, address_district, zip, city, state,
    rep_name, rep_document, rep_role, contact_name, contact_role, contact_email, contact_phone, message)
  values (
    v_kind, v_name, v_document, v_email, public.intake_text(p, 'phone', 30),
    public.intake_text(p, 'street', 120), public.intake_text(p, 'number', 20),
    public.intake_text(p, 'complement', 80), public.intake_text(p, 'district', 80),
    v_zip, public.intake_text(p, 'city', 80), v_state,
    public.intake_text(p, 'rep_name', 120), v_rep_document, public.intake_text(p, 'rep_role', 80),
    public.intake_text(p, 'contact_name', 120), public.intake_text(p, 'contact_role', 80),
    public.intake_text(p, 'contact_email', 160), public.intake_text(p, 'contact_phone', 30),
    public.intake_text(p, 'message', 2000));
end;
$$;

-- Converte a ficha em cliente (lead) com o contato principal, numa transação só.
create or replace function public.intake_convert(p_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v public.client_intakes;
  v_client uuid;
begin
  if not public.has_perm('clientes', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  select * into v from public.client_intakes where id = p_id for update;
  if not found then
    raise exception 'Ficha não encontrada.' using errcode = 'P0001';
  end if;
  if v.status <> 'pendente' then
    raise exception 'Esta ficha já foi tratada.' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.clients where document = v.document) then
    raise exception 'Já existe um cliente com este CNPJ/CPF. Descarte a ficha ou atualize o cliente existente.'
      using errcode = 'P0001';
  end if;

  insert into public.clients (
    kind, name, document, email, phone, stage, city, state,
    address_street, address_number, address_complement, address_district, zip,
    rep_name, rep_document, rep_role, notes)
  values (
    v.kind, v.name, v.document, nullif(v.email, ''), nullif(v.phone, ''), 'lead', v.city, v.state,
    v.address_street, v.address_number, v.address_complement, v.address_district, v.zip,
    v.rep_name, v.rep_document, v.rep_role,
    case when v.message = '' then '' else 'Mensagem enviada na ficha: ' || v.message end)
  returning id into v_client;

  if v.contact_name <> '' then
    insert into public.client_contacts (client_id, name, role, email, phone, is_primary)
    values (v_client, v.contact_name, v.contact_role, nullif(v.contact_email, ''), nullif(v.contact_phone, ''), true);
  end if;

  update public.client_intakes
  set status = 'convertida', client_id = v_client, reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id;
  return v_client;
end;
$$;

create or replace function public.intake_discard(p_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.has_perm('clientes', 2) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  update public.client_intakes
  set status = 'descartada', discard_reason = left(btrim(coalesce(p_reason, '')), 1000),
      reviewed_by = auth.uid(), reviewed_at = now()
  where id = p_id and status = 'pendente';
  if not found then
    raise exception 'Ficha não encontrada ou já tratada.' using errcode = 'P0001';
  end if;
end;
$$;

-- Funções: só o envio é público (anon); o resto, só para quem está logado.
revoke execute on function
  public.intake_text(jsonb, text, integer), public.submit_client_intake(jsonb, text),
  public.intake_convert(uuid), public.intake_discard(uuid, text)
from public, anon, authenticated;
grant execute on function public.submit_client_intake(jsonb, text) to anon, authenticated;
grant execute on function public.intake_convert(uuid), public.intake_discard(uuid, text) to authenticated;
