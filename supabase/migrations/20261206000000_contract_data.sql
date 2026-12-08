-- Dados que o contrato exige: endereço e representante legal do cliente, e o perfil da própria empresa.
--
-- clients (novas colunas)   endereço completo e representante legal (quem assina pela empresa)
-- company_profile           dados da Domínia (razão social, CNPJ, endereço, representante, PIX…) numa linha só;
--                           viram variáveis `{{empresa_*}}` de propostas e contratos — nada disso fica fixo no código
--
-- Acesso: funcionalidade `empresa` (ver = 1, editar = 2). Propostas e contratos leem o perfil pela função
-- `company_for_documents()` (security definer), sem abrir a tabela a quem só tem essas permissões.

-- Cliente: endereço e representante ----------------------------------------------------------------

alter table public.clients
  add column address_street text not null default '' check (char_length(address_street) <= 120),
  add column address_number text not null default '' check (char_length(address_number) <= 20),
  add column address_complement text not null default '' check (char_length(address_complement) <= 80),
  add column address_district text not null default '' check (char_length(address_district) <= 80),
  add column zip text not null default '' check (zip = '' or zip ~ '^[0-9]{8}$'),
  add column rep_name text not null default '' check (char_length(rep_name) <= 120),
  add column rep_document text not null default '' check (rep_document = '' or rep_document ~ '^[0-9]{11}$'),
  add column rep_role text not null default '' check (char_length(rep_role) <= 80);

grant insert (address_street, address_number, address_complement, address_district, zip, rep_name, rep_document, rep_role)
  on public.clients to authenticated;
grant update (address_street, address_number, address_complement, address_district, zip, rep_name, rep_document, rep_role)
  on public.clients to authenticated;

-- Perfil da empresa ------------------------------------------------------------------------------

create table public.company_profile (
  -- Linha única: a chave é sempre `true`.
  id boolean primary key default true check (id),
  legal_name text not null default '' check (char_length(legal_name) <= 160),
  document text not null default '' check (document = '' or document ~ '^[0-9]{14}$'),
  address_street text not null default '' check (char_length(address_street) <= 120),
  address_number text not null default '' check (char_length(address_number) <= 20),
  address_complement text not null default '' check (char_length(address_complement) <= 80),
  address_district text not null default '' check (char_length(address_district) <= 80),
  zip text not null default '' check (zip = '' or zip ~ '^[0-9]{8}$'),
  city text not null default '' check (char_length(city) <= 80),
  state text not null default '' check (state = '' or state ~ '^[A-Z]{2}$'),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (email = '' or email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  rep_name text not null default '' check (char_length(rep_name) <= 120),
  rep_document text not null default '' check (rep_document = '' or rep_document ~ '^[0-9]{11}$'),
  rep_role text not null default '' check (char_length(rep_role) <= 80),
  pix_key text not null default '' check (char_length(pix_key) <= 120),
  bank text not null default '' check (char_length(bank) <= 80),
  beneficiary text not null default '' check (char_length(beneficiary) <= 160),
  updated_by uuid default auth.uid() references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

insert into public.company_profile (id) values (true);

create trigger company_profile_touch before update on public.company_profile
  for each row execute function public.touch_updated_at();

-- Quem altera fica registrado (o navegador não escolhe).
create or replace function public.company_profile_stamp()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_by := auth.uid();
  return new;
end;
$$;

create trigger company_profile_stamp before update on public.company_profile
  for each row execute function public.company_profile_stamp();

-- O perfil como as propostas e os contratos o usam (para quem edita um deles ou vê o perfil).
create or replace function public.company_for_documents()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not (public.has_perm('propostas', 2) or public.has_perm('contratos', 2) or public.has_perm('empresa', 1)) then
    raise exception 'Sem permissão.' using errcode = '42501';
  end if;
  return (
    select jsonb_build_object(
      'legal_name', c.legal_name, 'document', c.document,
      'street', c.address_street, 'number', c.address_number, 'complement', c.address_complement,
      'district', c.address_district, 'zip', c.zip, 'city', c.city, 'state', c.state,
      'phone', c.phone, 'email', c.email,
      'rep_name', c.rep_name, 'rep_document', c.rep_document, 'rep_role', c.rep_role,
      'pix_key', c.pix_key, 'bank', c.bank, 'beneficiary', c.beneficiary)
    from public.company_profile c where c.id);
end;
$$;

-- Permissões -------------------------------------------------------------------------------------

select public.register_feature('empresa', 'Dados da empresa', 'Dados da Domínia usados em propostas e contratos', 70, 2, 0, false);

alter table public.company_profile enable row level security;

grant select on public.company_profile to authenticated;
grant update (legal_name, document, address_street, address_number, address_complement, address_district, zip,
              city, state, phone, email, rep_name, rep_document, rep_role, pix_key, bank, beneficiary)
  on public.company_profile to authenticated;
grant all on public.company_profile to service_role;

create policy "Empresa: ver" on public.company_profile for select to authenticated using (public.has_perm('empresa', 1));
create policy "Empresa: editar" on public.company_profile for update to authenticated
  using (public.has_perm('empresa', 2)) with check (public.has_perm('empresa', 2));
-- (linha única, criada aqui: o navegador não insere nem apaga)

revoke execute on function public.company_profile_stamp(), public.company_for_documents() from public, anon, authenticated;
grant execute on function public.company_for_documents() to authenticated;

-- O contrato passa a levar o endereço e o representante do cliente.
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
      'street', c.address_street, 'number', c.address_number, 'complement', c.address_complement,
      'district', c.address_district, 'zip', c.zip,
      'rep_name', c.rep_name, 'rep_document', c.rep_document, 'rep_role', c.rep_role,
      'contact', (select jsonb_build_object('name', k.name, 'role', k.role, 'email', k.email, 'phone', k.phone)
                  from public.client_contacts k where k.client_id = c.id
                  order by k.is_primary desc, k.created_at limit 1))
    from public.clients c where c.id = p_client);
end;
$$;
